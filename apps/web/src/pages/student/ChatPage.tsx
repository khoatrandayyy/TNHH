import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { MessageOutlined, ReadOutlined } from '@ant-design/icons';
import { Button, Input, Skeleton } from 'antd';
import type { TextAreaRef } from 'antd/es/input/TextArea';
import axios from 'axios';
import { Link } from 'react-router-dom';
import { CHAT_LIMIT_MESSAGE, CHAT_MAX_MESSAGE_LENGTH, type ChatAnswer, type ChatQuota } from '@dt06/shared';
import { EmptyState } from '../../components/EmptyState';
import { ErrorBanner } from '../../components/ErrorBanner';
import { PageHeader } from '../../components/PageHeader';
import { StatusTag } from '../../components/StatusTag';
import { api, getErrorMessage } from '../../lib/api';
import './chat.css';

interface Turn {
  id: number;
  question: string;
  answer?: ChatAnswer;
}

const detailPath = (name: string) => `/student?q=${encodeURIComponent(name)}`;

/** TM-04 (BR-17, BR-18): hỏi gợi ý / tóm tắt học liệu. Hội thoại chỉ giữ trên màn hình, không lưu. */
export function ChatPage() {
  const [quota, setQuota] = useState<ChatQuota | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<{ message: string; question: string } | null>(null);
  const [limitReached, setLimitReached] = useState(false);
  const nextId = useRef(1);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<TextAreaRef>(null);

  useEffect(() => {
    api
      .get<ChatQuota>('/chat/quota')
      .then((res) => {
        setQuota(res.data);
        if (res.data.remainingToday <= 0) setLimitReached(true);
      })
      .catch(() => setQuota(null));
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [turns]);

  // Ô nhập bị khóa khi đang gửi; gửi xong trả focus để hỏi tiếp ngay.
  const asked = turns.length > 0 || error !== null;
  useEffect(() => {
    if (!sending && asked) inputRef.current?.focus();
  }, [sending, asked]);

  const send = async (question: string) => {
    const q = question.trim();
    if (!q || sending || limitReached) return;
    const id = nextId.current++;
    setError(null);
    setSending(true);
    setTurns((t) => [...t, { id, question: q }]);
    setText('');
    try {
      const { data } = await api.post<ChatAnswer>('/chat/ask', { message: q });
      setTurns((t) => t.map((x) => (x.id === id ? { ...x, answer: data } : x)));
      setQuota((cur) => (cur ? { ...cur, remainingToday: data.remainingToday } : cur));
      if (data.remainingToday <= 0) setLimitReached(true);
    } catch (err) {
      setTurns((t) => t.filter((x) => x.id !== id));
      if (axios.isAxiosError(err) && err.response?.status === 429) {
        setLimitReached(true);
        setQuota((cur) => (cur ? { ...cur, remainingToday: 0 } : cur));
      } else {
        // Giữ lại câu hỏi để SV thử lại, không mất chữ đã gõ.
        setText(q);
        setError({ message: getErrorMessage(err), question: q });
      }
    } finally {
      setSending(false);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void send(text);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send(text);
    }
  };

  const counter = quota && (
    <span className="chat-quota">
      Còn{' '}
      <span className="num">
        {quota.remainingToday}/{quota.dailyLimit}
      </span>{' '}
      lượt hỏi hôm nay
    </span>
  );

  return (
    <>
      <PageHeader title="Hỏi trợ lý học liệu" description="Hỏi để được gợi ý hoặc tóm tắt học liệu có trong thư viện." extra={counter} />

      {error && <ErrorBanner message={error.message} onRetry={() => void send(error.question)} />}

      {turns.length === 0 ? (
        <EmptyState
          icon={<MessageOutlined />}
          title="Bạn muốn tìm học liệu gì?"
          hint="Ví dụ: “Gợi ý sách Giải tích 2” hoặc “Tóm tắt sách Cấu trúc dữ liệu”."
        />
      ) : (
        <ol className="chat-log" role="log" aria-live="polite" aria-label="Hội thoại với trợ lý">
          {turns.map((t) => (
            <li key={t.id} className="chat-turn">
              <div className="chat-bubble chat-bubble--me">
                <span className="sr-only">Bạn hỏi: </span>
                {t.question}
              </div>
              <div className="chat-bubble chat-bubble--bot">
                {!t.answer ? (
                  <div aria-busy="true" aria-label="Trợ lý đang trả lời">
                    <Skeleton active title={false} paragraph={{ rows: 3 }} />
                  </div>
                ) : (
                  <>
                    <span className="sr-only">Trợ lý trả lời: </span>
                    <p className="chat-answer">{t.answer.answer}</p>
                    {t.answer.citations.length > 0 && (
                      <ul className="chat-citations" aria-label="Học liệu được nhắc tới">
                        {t.answer.citations.map((c) => (
                          <li key={c.titleId}>
                            <Link to={detailPath(c.name)} className="chat-citation">
                              <ReadOutlined aria-hidden="true" />
                              <span>{c.name}</span>
                              <span className="num chat-citation__code">{c.code}</span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
      <div ref={endRef} />

      <form className="chat-composer" onSubmit={onSubmit}>
        {limitReached ? (
          <div role="alert">
            <StatusTag kind="warning">{CHAT_LIMIT_MESSAGE}</StatusTag>
          </div>
        ) : (
          <>
            <label htmlFor="chat-question" className="chat-composer__label">
              Câu hỏi
            </label>
            <Input.TextArea
              id="chat-question"
              ref={inputRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={onKeyDown}
              autoSize={{ minRows: 2, maxRows: 6 }}
              maxLength={CHAT_MAX_MESSAGE_LENGTH}
              showCount
              disabled={sending}
            />
            <div className="chat-composer__actions">
              <Button type="primary" htmlType="submit" shape="round" disabled={sending || !text.trim()}>
                Gửi câu hỏi
              </Button>
            </div>
          </>
        )}
      </form>
    </>
  );
}
