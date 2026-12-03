import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { CloseOutlined, MessageOutlined, ReadOutlined } from '@ant-design/icons';
import { Button, Input } from 'antd';
import { useSearchParams } from 'react-router-dom';
import { CHAT_MAX_MESSAGE_LENGTH, type AssistantBook } from '@dt06/shared';
import { StatusTag } from '../components/StatusTag';
import type { BotTurn } from './script';
import { useAssistant } from './useAssistant';
import './assistant.css';

/** TM-04: bong bóng trợ lý ở mọi trang SV. `?assistant=open` mở sẵn (đường dẫn cũ /student/chat). */
export function AssistantBubble() {
  const [params, setParams] = useSearchParams();
  const asked = params.get('assistant') === 'open';
  const [open, setOpen] = useState(asked);
  const [text, setText] = useState('');
  const { turns, busy, remaining, start, act, send, book } = useAssistant();
  const panelRef = useRef<HTMLElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const fabRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  const inputId = useId();

  // Mở ngay khi render nếu đường dẫn yêu cầu, rồi bỏ tham số để đóng được.
  if (asked && !open) setOpen(true);
  useEffect(() => {
    if (!asked) return;
    const next = new URLSearchParams(params);
    next.delete('assistant');
    setParams(next, { replace: true });
  }, [asked, params, setParams]);

  useEffect(() => {
    if (open) {
      start();
      panelRef.current?.focus();
    } else if (returnFocus.current) {
      returnFocus.current = false;
      fabRef.current?.focus();
    }
  }, [open, start]);

  // Cuộn tới tin mới nhất.
  useEffect(() => {
    if (open && logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [open, turns, busy]);

  // Nút gợi ý vừa bấm bị khóa rồi biến mất: giữ focus trong khung chat cho người dùng bàn phím.
  useEffect(() => {
    if (!open) return;
    const active = document.activeElement as HTMLButtonElement | null;
    if (!active || active === document.body || (panelRef.current?.contains(active) && active.disabled)) panelRef.current?.focus();
  }, [open, turns, busy]);

  const close = () => {
    returnFocus.current = true;
    setOpen(false);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !e.nativeEvent.isComposing) close();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy || !text.trim()) return;
    send(text);
    setText('');
  };

  const latestList = turns.reduce((at, t, i) => (t.from === 'bot' && t.books?.length ? i : at), -1);

  return (
    <>
      {open && (
        <section ref={panelRef} className="assistant" role="dialog" aria-label="Trợ lý học liệu" tabIndex={-1} onKeyDown={onKeyDown}>
          <header className="assistant__head">
            <div className="assistant__title">
              <strong>Trợ lý học liệu</strong>
              {remaining !== null && <span className="assistant__quota num">Còn {remaining} lượt hỏi AI hôm nay</span>}
            </div>
            <Button type="text" shape="circle" aria-label="Đóng trợ lý" icon={<CloseOutlined />} onClick={close} />
          </header>
          <div ref={logRef} className="assistant__log" role="log" aria-live="polite" aria-label="Hội thoại với trợ lý">
            <ol className="assistant__turns">
              {turns.map((t, i) =>
                t.from === 'me' ? (
                  <li key={i} className="assistant__msg assistant__msg--me">
                    {t.text}
                  </li>
                ) : (
                  <BotMessage key={i} turn={t} latest={i === turns.length - 1} latestList={i === latestList} disabled={busy} onAct={act} onBook={book} />
                ),
              )}
              {busy && (
                <li className="assistant__msg assistant__msg--bot" aria-label="Trợ lý đang trả lời">
                  …
                </li>
              )}
            </ol>
          </div>
          <form className="assistant__composer" onSubmit={submit}>
            <label htmlFor={inputId} className="assistant__label">
              Tin nhắn cho trợ lý
            </label>
            <div className="assistant__composer-row">
              <Input id={inputId} value={text} maxLength={CHAT_MAX_MESSAGE_LENGTH} autoComplete="off" onChange={(e) => setText(e.target.value)} />
              <Button className="btn-navy" htmlType="submit" shape="round" disabled={busy || !text.trim()}>
                Gửi
              </Button>
            </div>
          </form>
        </section>
      )}
      <button
        ref={fabRef}
        type="button"
        className="assistant-fab"
        aria-label={open ? 'Đóng trợ lý' : 'Mở trợ lý học liệu'}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => (open ? close() : setOpen(true))}
      >
        {open ? <CloseOutlined aria-hidden="true" /> : <MessageOutlined aria-hidden="true" />}
      </button>
    </>
  );
}

interface BotMessageProps {
  turn: BotTurn;
  /** Lượt cuối cùng: còn hiện nút gợi ý và nút đặt. */
  latest: boolean;
  /** Danh sách sách gần nhất: các nút của nó vẫn dùng được dưới câu hỏi ngược. */
  latestList: boolean;
  disabled: boolean;
  onAct: ReturnType<typeof useAssistant>['act'];
  onBook: (titleId: string) => void;
}

function BotMessage({ turn, latest, latestList, disabled, onAct, onBook }: BotMessageProps) {
  const id = useId();
  const offer = latest ? turn.book : undefined;
  return (
    <li className="assistant__msg assistant__msg--bot">
      <p className="assistant__text">{turn.text}</p>
      {turn.books && (
        <ol className="assistant__books">
          {turn.books.map((b, i) => {
            const nameId = `${id}-${i}`;
            return (
              <li key={b.titleId} className="assistant__book">
                <div id={nameId} className="assistant__book-name">
                  <ReadOutlined aria-hidden="true" />
                  <span>
                    {i + 1}. {b.name}
                  </span>
                </div>
                {b.course && (
                  <div className="assistant__book-meta">
                    {turn.curriculum ? `Giáo trình chính môn ${b.course.name}` : b.course.name}
                    {b.isElective && ' (môn tổ hợp)'}
                  </div>
                )}
                <BookStatus book={b} />
                {latestList && (
                  <div className="assistant__actions">
                    <Button shape="round" disabled={disabled} aria-describedby={nameId} onClick={() => onAct({ type: 'summary', titleId: b.titleId }, `Tóm tắt: ${b.name}`)}>
                      Tóm tắt
                    </Button>
                    <Button shape="round" disabled={disabled} aria-describedby={nameId} onClick={() => onAct({ type: 'choose', titleId: b.titleId }, `Chốt: ${b.name}`)}>
                      Chốt cuốn này
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {turn.note && <p className="assistant__note">{turn.note}</p>}
      {offer && (
        <div className="assistant__offer">
          <p className="assistant__note">{offer.name}</p>
          <Button className="btn-navy" shape="round" disabled={disabled} onClick={() => onBook(offer.titleId)}>
            Đặt ngay
          </Button>
        </div>
      )}
      {(latest || latestList) && turn.replies.length > 0 && (
        <div className="assistant__actions">
          {turn.replies.map((r) => (
            <Button key={r.label} shape="round" disabled={disabled} onClick={() => onAct(r.action, r.label)}>
              {r.label}
            </Button>
          ))}
        </div>
      )}
    </li>
  );
}

/** Tình trạng bản cứng và quan hệ của SV với cuốn sách (icon + chữ). */
function BookStatus({ book: b }: { book: AssistantBook }) {
  return (
    <div className="assistant__book-status num">
      {b.availableCopies > 0 ? (
        <StatusTag kind="success">{`còn ${b.availableCopies}/${b.totalCopies} bản`}</StatusTag>
      ) : (
        <StatusTag kind="warning">{b.waitingCount ? `hết bản, ${b.waitingCount} người chờ` : 'hết bản'}</StatusTag>
      )}
      {b.mine?.status === 'DangCho' && <StatusTag kind="info">{b.mine.position ? `bạn đang chờ · vị trí ${b.mine.position}` : 'bạn đang chờ'}</StatusTag>}
      {b.mine?.status === 'DuocGiu' && <StatusTag kind="info">được giữ cho bạn</StatusTag>}
      {b.mine?.status === 'DangMuon' && <StatusTag kind="neutral">bạn đang mượn</StatusTag>}
    </div>
  );
}
