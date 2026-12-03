import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import {
  ASSISTANT_PAGE_SIZE, CHAT_LIMIT_MESSAGE, ErrorCode,
  type AssistantBook, type AssistantBookDetail, type AssistantContext, type CreateRequestResult, type NextTermPicks, type UnderstandResult,
} from '@dt06/shared';
import { useAuth } from '../auth/auth-context';
import { api, getErrorMessage } from '../lib/api';
import * as S from './script';

interface Saved {
  turns: S.Turn[];
  /** Sách đang hiện – ứng viên cho "cuốn 2", "cuốn này". */
  shown: AssistantBook[];
  /** Cuốn vừa xem tóm tắt / vừa chốt. */
  focus: string | null;
  /** Câu kế tiếp là tên môn / tên sách cần tìm (0 token). */
  awaitingQuery: boolean;
}

const EMPTY: Saved = { turns: [], shown: [], focus: null, awaitingQuery: false };

function load(key: string): Saved {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) ?? '') as Saved;
    return Array.isArray(saved.turns) ? { ...EMPTY, ...saved } : EMPTY;
  } catch {
    return EMPTY;
  }
}

/** Hội thoại giữ trong sessionStorage theo SV: còn khi chuyển trang / tải lại, mất khi đăng xuất. */
export function useAssistant() {
  const { profile } = useAuth();
  const key = `${S.STORAGE_PREFIX}${profile?.id ?? 'anon'}`;
  const [state, setState] = useState<Saved>(() => load(key));
  const [busy, setBusy] = useState(false);
  const [remaining, setRemaining] = useState<number | null>(null);
  const stateRef = useRef(state);
  const busyRef = useRef(false);
  const quotaAsked = useRef(false);

  useEffect(() => {
    stateRef.current = state;
    sessionStorage.setItem(key, JSON.stringify(state));
  }, [key, state]);

  const push = useCallback((...turns: S.Turn[]) => setState((s) => ({ ...s, turns: [...s.turns, ...turns] })), []);
  const patch = useCallback((p: Partial<Saved>) => setState((s) => ({ ...s, ...p })), []);

  /** Mỗi lúc một việc; lỗi hiện ngay trong hội thoại, giữ nguyên lý do API trả về. */
  const run = useCallback(
    async (work: () => Promise<void>) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setBusy(true);
      try {
        await work();
      } catch (err) {
        if (axios.isAxiosError<{ code?: string }>(err) && err.response?.data?.code === ErrorCode.CHAT_DAILY_LIMIT) {
          setRemaining(0);
          push(S.errorTurn(`${CHAT_LIMIT_MESSAGE}. Bạn vẫn dùng được các nút gợi ý.`));
        } else {
          push(S.errorTurn(getErrorMessage(err)));
        }
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [push],
  );

  const loadContext = useCallback(async () => {
    const { data } = await api.get<AssistantContext>('/chat/context');
    setRemaining(data.remainingToday);
    return data;
  }, []);

  /** Mở khung chat: chưa có hội thoại thì chào; vừa tải lại trang thì chỉ đọc lại số lượt. */
  const start = useCallback(() => {
    if (!profile) return;
    if (stateRef.current.turns.length === 0) {
      quotaAsked.current = true;
      void run(async () => push(S.greeting(profile.fullName, await loadContext())));
    } else if (!quotaAsked.current) {
      quotaAsked.current = true;
      loadContext().catch(() => {
        quotaAsked.current = false;
      });
    }
  }, [profile, push, run, loadContext]);

  const showList = useCallback(
    (turn: S.BotTurn, books: AssistantBook[]) => {
      if (books.length) patch({ shown: books, focus: null });
      push(turn, ...(books.length ? [S.askBackAfterList()] : []));
    },
    [patch, push],
  );

  const find = useCallback(
    async (query: string) => {
      const { data } = await api.get<AssistantBook[]>('/chat/search', { params: { q: query } });
      showList(S.searchTurn(query, data), data);
    },
    [showList],
  );

  const perform = useCallback(
    async (a: S.Action) => {
      patch({ awaitingQuery: a.type === 'ask-find' });
      switch (a.type) {
        case 'next-term':
        case 'more': {
          const { data } = await api.get<NextTermPicks>('/chat/next-term', { params: { offset: a.type === 'more' ? a.offset : 0 } });
          // Không biết kỳ tới học gì: trợ lý hỏi tên môn, câu trả lời được tìm thẳng.
          if (data.source === 'none') patch({ awaitingQuery: true });
          showList(S.nextTermTurn(data), data.books);
          return;
        }
        case 'ask-find':
          push(S.askFindTurn());
          return;
        case 'summary': {
          const { data } = await api.post<AssistantBookDetail>(`/chat/books/${a.titleId}/summary`);
          patch({ focus: a.titleId });
          const turn = S.summaryTurn(data);
          push(turn, ...(data.summary ? [S.askBackAfterSummary(turn)] : []));
          // Viết tóm tắt lần đầu có trừ lượt, API không trả số còn lại nên đọc lại.
          await loadContext().catch(() => undefined);
          return;
        }
        case 'choose':
        case 'book': {
          const { data } = await api.get<AssistantBookDetail>(`/chat/books/${a.titleId}`);
          patch({ focus: a.titleId });
          push(S.chooseTurn(data));
          return;
        }
      }
    },
    [patch, push, showList, loadContext],
  );

  const act = useCallback(
    (a: S.Action, label?: string) => {
      if (busyRef.current) return;
      if (label) push({ from: 'me', text: label });
      void run(() => perform(a));
    },
    [push, run, perform],
  );

  const send = useCallback(
    (raw: string) => {
      const text = raw.trim();
      if (!text || busyRef.current) return;
      const { shown, focus, awaitingQuery, turns } = stateRef.current;
      push({ from: 'me', text });
      void run(async () => {
        if (awaitingQuery) {
          patch({ awaitingQuery: false });
          await find(text);
          return;
        }
        const candidates = shown.slice(0, ASSISTANT_PAGE_SIZE).map((b) => b.titleId);
        const { data: r } = await api.post<UnderstandResult>('/chat/understand', { message: text, candidates });
        setRemaining(r.remainingToday);
        switch (r.intent) {
          case 'summary':
          case 'choose': {
            const only = shown.length === 1 ? shown[0]!.titleId : null;
            const titleId = r.titleId ?? only ?? (r.intent === 'choose' ? focus : null);
            if (titleId) await perform({ type: r.intent, titleId });
            else push(shown.length ? S.pickBookTurn(shown, r.intent) : S.errorTurn('Bạn chọn sách trước nhé.'));
            return;
          }
          case 'find':
            await find(r.query ?? text);
            return;
          case 'more':
            await perform({ type: 'more', offset: S.lastMoreOffset(turns) });
            return;
          case 'next-term':
            await perform({ type: 'next-term' });
            return;
          case 'greet':
            push(S.greeting(profile?.fullName ?? '', await loadContext()));
            return;
          case 'out-of-scope':
            push(S.outOfScopeTurn());
            return;
        }
      });
    },
    [profile, push, patch, run, perform, find, loadContext],
  );

  /** Đặt sách qua API gửi yêu cầu (SV-02). */
  const book = useCallback(
    (titleId: string) => {
      void run(async () => {
        const { data } = await api.post<CreateRequestResult>('/requests', { titleId });
        push(S.bookedTurn(data));
      });
    },
    [push, run],
  );

  return { turns: state.turns, busy, remaining, start, act, send, book };
}
