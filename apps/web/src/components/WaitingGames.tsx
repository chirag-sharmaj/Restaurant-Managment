import { useEffect, useMemo, useState } from 'react';
import { RotateCcw, ArrowLeft, BellRing, CheckCircle2 } from 'lucide-react';

type Cell = 'X' | 'O' | null;

const WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function checkWinner(board: Cell[]): { winner: 'X' | 'O' | 'DRAW' | null; line: number[] | null } {
  for (const [a, b, c] of WIN_LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line: [a, b, c] };
    }
  }
  if (board.every((cell) => cell !== null)) {
    return { winner: 'DRAW', line: null };
  }
  return { winner: null, line: null };
}

function chooseBotMove(board: Cell[]): number {
  const empty = board.map((v, i) => (v === null ? i : -1)).filter((i) => i !== -1);
  if (empty.length === 0) return -1;

  for (const idx of empty) {
    const copy = [...board];
    copy[idx] = 'O';
    if (checkWinner(copy).winner === 'O') return idx;
  }
  for (const idx of empty) {
    const copy = [...board];
    copy[idx] = 'X';
    if (checkWinner(copy).winner === 'X') return idx;
  }
  if (board[4] === null) return 4;
  const corners = [0, 2, 6, 8].filter((i) => board[i] === null);
  if (corners.length > 0) return corners[Math.floor(Math.random() * corners.length)];
  return empty[Math.floor(Math.random() * empty.length)];
}

export function isWaitingGameEligible(orders: any[] = [], sessionStatus?: string): boolean {
  if (sessionStatus === 'CLOSED') return false;
  return orders.some((o) => ['SUBMITTED', 'ACCEPTED', 'PREPARING', 'READY'].includes(o.status));
}

export function WaitingGames({
  orders,
  sessionStatus,
  primaryColor,
  accentColor,
  onExit,
  onGoToBill,
}: {
  orders: any[];
  sessionStatus?: string;
  primaryColor: string;
  accentColor: string;
  onExit: () => void;
  onGoToBill: () => void;
}) {
  const eligible = useMemo(() => isWaitingGameEligible(orders, sessionStatus), [orders, sessionStatus]);
  const [gameTab, setGameTab] = useState<'TTT' | 'RPS'>('TTT');

  const [board, setBoard] = useState<Cell[]>(Array(9).fill(null));
  const [isPlayerTurn, setIsPlayerTurn] = useState(true);
  const [scores, setScores] = useState({ you: 0, bot: 0, draw: 0 });
  const { winner, line } = useMemo(() => checkWinner(board), [board]);

  const [rpsResult, setRpsResult] = useState<{ you: string; bot: string; outcome: string } | null>(null);

  const activeOrders = orders.filter((o) => ['SUBMITTED', 'ACCEPTED', 'PREPARING', 'READY'].includes(o.status));
  const readyOrders = orders.filter((o) => o.status === 'READY');

  useEffect(() => {
    if (!eligible || isPlayerTurn || winner) return;
    const timer = setTimeout(() => {
      const move = chooseBotMove(board);
      if (move === -1) return;
      const next = [...board];
      next[move] = 'O';
      setBoard(next);
      const res = checkWinner(next);
      if (res.winner === 'O') setScores((s) => ({ ...s, bot: s.bot + 1 }));
      else if (res.winner === 'DRAW') setScores((s) => ({ ...s, draw: s.draw + 1 }));
      setIsPlayerTurn(true);
    }, 320);
    return () => clearTimeout(timer);
  }, [board, isPlayerTurn, winner, eligible]);

  const handleCellClick = (idx: number) => {
    if (!eligible || !isPlayerTurn || winner || board[idx] !== null) return;
    const next = [...board];
    next[idx] = 'X';
    setBoard(next);
    const res = checkWinner(next);
    if (res.winner === 'X') setScores((s) => ({ ...s, you: s.you + 1 }));
    else if (res.winner === 'DRAW') setScores((s) => ({ ...s, draw: s.draw + 1 }));
    else setIsPlayerTurn(false);
  };

  const resetTtt = () => {
    setBoard(Array(9).fill(null));
    setIsPlayerTurn(true);
  };

  const playRps = (choice: 'Rock' | 'Paper' | 'Scissors') => {
    if (!eligible) return;
    const opts = ['Rock', 'Paper', 'Scissors'] as const;
    const bot = opts[Math.floor(Math.random() * opts.length)];
    let outcome = 'Draw';
    if (
      (choice === 'Rock' && bot === 'Scissors') ||
      (choice === 'Paper' && bot === 'Rock') ||
      (choice === 'Scissors' && bot === 'Paper')
    ) {
      outcome = 'You win this round';
    } else if (choice !== bot) {
      outcome = 'Bot wins this round';
    }
    setRpsResult({ you: choice, bot, outcome });
  };

  return (
    <div className="space-y-4">
      {/* Live Kitchen Status Bar */}
      <div className="bg-white border border-[#E4DDD1] rounded-lg p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-semibold text-stone-700">Live kitchen status</div>
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1 text-xs font-semibold text-stone-700 hover:text-stone-950 underline underline-offset-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Return to orders
          </button>
        </div>

        {readyOrders.length > 0 && (
          <div
            className="flex items-center gap-2 px-3 py-2 rounded-md text-xs font-semibold text-white"
            style={{ backgroundColor: primaryColor }}
          >
            <BellRing className="w-4 h-4 shrink-0" />
            <span>
              {readyOrders.map((o) => o.orderNumber).join(', ')} is ready and heading to your table.
            </span>
          </div>
        )}

        {activeOrders.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {activeOrders.map((o) => (
              <div
                key={o.id}
                className="inline-flex items-center gap-2 px-2.5 py-1 rounded bg-[#FAF7F2] border border-[#E4DDD1] text-xs"
              >
                <span className="font-semibold text-stone-900">{o.orderNumber}</span>
                <span className="text-stone-600">{o.status.charAt(0) + o.status.slice(1).toLowerCase()}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 bg-emerald-50 border border-emerald-200 rounded-md p-3">
            <div className="flex items-center gap-2 text-xs text-emerald-950 font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>Your order has been served. Waiting games are now closed.</span>
            </div>
            <button
              type="button"
              onClick={onGoToBill}
              className="px-3.5 py-1.5 rounded-md text-xs font-semibold text-white cursor-pointer"
              style={{ backgroundColor: primaryColor }}
            >
              View bill &amp; pay
            </button>
          </div>
        )}
      </div>

      {/* Tabletop Game Surface */}
      <div className="bg-white border border-[#E4DDD1] rounded-lg p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4DDD1] pb-3.5">
          <div>
            <h2 className="font-editorial text-xl font-semibold text-stone-900">Play while you wait</h2>
            <p className="text-xs text-stone-600">Tabletop games while the kitchen prepares your dishes</p>
          </div>
          <div className="flex gap-1 bg-[#F3EDE2] p-1 rounded-md border border-[#E4DDD1]">
            <button
              type="button"
              onClick={() => setGameTab('TTT')}
              className={`px-3 py-1 rounded text-xs font-semibold cursor-pointer ${
                gameTab === 'TTT' ? 'bg-white text-stone-900 shadow-2xs' : 'text-stone-600'
              }`}
            >
              Tic-Tac-Toe
            </button>
            <button
              type="button"
              onClick={() => setGameTab('RPS')}
              className={`px-3 py-1 rounded text-xs font-semibold cursor-pointer ${
                gameTab === 'RPS' ? 'bg-white text-stone-900 shadow-2xs' : 'text-stone-600'
              }`}
            >
              Rock Paper Scissors
            </button>
          </div>
        </div>

        {!eligible ? (
          <div className="py-8 text-center space-y-3">
            <p className="text-sm text-stone-600">All active orders have been served. Enjoy your meal.</p>
            <div className="flex justify-center gap-2">
              <button
                type="button"
                onClick={onExit}
                className="px-4 py-2 rounded-md border border-[#D8CFC0] text-xs font-semibold text-stone-800 cursor-pointer"
              >
                Back to orders
              </button>
              <button
                type="button"
                onClick={onGoToBill}
                className="px-4 py-2 rounded-md text-xs font-semibold text-white cursor-pointer"
                style={{ backgroundColor: primaryColor }}
              >
                Go to bill
              </button>
            </div>
          </div>
        ) : gameTab === 'TTT' ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs text-stone-600 bg-[#FAF7F2] px-4 py-2 rounded-md border border-[#E4DDD1]">
              <span>You (X): <strong className="text-stone-900 tabular-nums">{scores.you}</strong></span>
              <span>Draws: <strong className="text-stone-900 tabular-nums">{scores.draw}</strong></span>
              <span>Bot (O): <strong className="text-stone-900 tabular-nums">{scores.bot}</strong></span>
            </div>

            <div className="text-center text-xs font-semibold text-stone-700" aria-live="polite">
              {winner === 'X'
                ? 'You won this round.'
                : winner === 'O'
                ? 'Bot won this round.'
                : winner === 'DRAW'
                ? "It's a draw."
                : isPlayerTurn
                ? 'Your turn (X)'
                : 'Bot is choosing a square...'}
            </div>

            <div
              className="grid grid-cols-3 gap-2.5 max-w-[248px] mx-auto"
              role="grid"
              aria-label="Tic-Tac-Toe board"
            >
              {board.map((cell, idx) => {
                const isWinningCell = line?.includes(idx);
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={!eligible || !isPlayerTurn || Boolean(winner) || cell !== null}
                    onClick={() => handleCellClick(idx)}
                    aria-label={`Row ${Math.floor(idx / 3) + 1} Column ${(idx % 3) + 1}${cell ? `, ${cell}` : ''}`}
                    className={`df-btn h-[74px] rounded-md border text-2xl font-editorial font-bold flex items-center justify-center cursor-pointer disabled:cursor-default focus:outline-none focus:ring-2 focus:ring-stone-800 ${
                      isWinningCell
                        ? 'bg-amber-50 border-amber-400'
                        : 'bg-[#FAF7F2] border-[#D8CFC0] hover:bg-[#F3EDE2]'
                    }`}
                    style={{
                      color: cell === 'X' ? primaryColor : cell === 'O' ? accentColor : undefined,
                    }}
                  >
                    {cell && <span className="df-cell-pop">{cell}</span>}
                  </button>
                );
              })}
            </div>

            <div className="flex justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={resetTtt}
                className="df-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-[#D8CFC0] text-xs font-semibold text-stone-800 hover:bg-[#FAF7F2] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restart
              </button>
              <button
                type="button"
                onClick={onExit}
                className="df-btn px-4 py-2 rounded-md text-xs font-semibold text-white cursor-pointer"
                style={{ backgroundColor: primaryColor }}
              >
                Exit game
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4 text-center py-2">
            <p className="text-xs text-stone-600">Choose your move against the table bot:</p>
            <div className="flex justify-center gap-2.5">
              {(['Rock', 'Paper', 'Scissors'] as const).map((choice) => (
                <button
                  key={choice}
                  type="button"
                  onClick={() => playRps(choice)}
                  className="px-4 py-2.5 rounded-md border border-[#D8CFC0] bg-[#FAF7F2] hover:bg-[#F3EDE2] text-xs font-semibold text-stone-900 cursor-pointer"
                >
                  {choice}
                </button>
              ))}
            </div>
            {rpsResult && (
              <div className="p-3.5 rounded-md bg-[#FAF7F2] border border-[#E4DDD1] text-xs space-y-1 max-w-xs mx-auto">
                <div>
                  You chose <strong>{rpsResult.you}</strong> · Bot chose <strong>{rpsResult.bot}</strong>
                </div>
                <div className="font-semibold text-sm" style={{ color: primaryColor }}>
                  {rpsResult.outcome}
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={onExit}
              className="px-4 py-2 rounded-md border border-[#D8CFC0] text-xs font-semibold text-stone-700 cursor-pointer"
            >
              Exit game
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
