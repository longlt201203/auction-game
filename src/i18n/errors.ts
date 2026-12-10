// Game rule errors: the server sends a code + params, and each client shows the message in its player's
// language. The English text is also the Error message on the server (logs, fallback).
import { formatNumber, type Locale } from "@/shared/i18n";

export interface GameErrorParams {
  game_started: Record<string, never>;
  room_full: { max: number };
  host_only_start: Record<string, never>;
  not_enough_players: { min: number };
  box_generation_failed: { reason: string };
  not_in_game: Record<string, never>;
  no_auction: Record<string, never>;
  not_purchase_phase: Record<string, never>;
  clue_not_offered: Record<string, never>;
  clue_already_bought: Record<string, never>;
  purchase_limit: { limit: number };
  cannot_afford_clue: Record<string, never>;
  buff_not_offered: Record<string, never>;
  buff_already_bought: Record<string, never>;
  cannot_afford_buff: Record<string, never>;
  nothing_to_finish: Record<string, never>;
  sealed_over: Record<string, never>;
  invalid_sealed_bid: Record<string, never>;
  bid_over_balance: Record<string, never>;
  live_not_running: Record<string, never>;
  already_leader: Record<string, never>;
  dropped_out: Record<string, never>;
  no_bids_left: { limit: number };
  bid_too_low: { min: number };
  leader_cannot_drop: Record<string, never>;
  final_already_called: Record<string, never>;
  final_call_unavailable: { firstRound: number };
  not_playing: Record<string, never>;
  not_finished: Record<string, never>;
  not_all_ready: { count: number };
  out_of_money: Record<string, never>;
  invalid_player_id: Record<string, never>;
  name_required: Record<string, never>;
  name_too_long: { max: number };
  room_not_found: Record<string, never>;
  internal: Record<string, never>;
}
export type GameErrorCode = keyof GameErrorParams;

type ErrorMessages = { [K in GameErrorCode]: (p: GameErrorParams[K], n: (v: number) => string) => string };

const MESSAGES: Record<Locale, ErrorMessages> = {
  en: {
    game_started: () => "This game has already started",
    room_full: ({ max }) => `The room is full (${max} players)`,
    host_only_start: () => "Only the host can start the game",
    not_enough_players: ({ min }) => `At least ${min} players are needed`,
    box_generation_failed: ({ reason }) => `Can't generate the mystery box: ${reason}`,
    not_in_game: () => "You are not in this game",
    no_auction: () => "There is no auction running",
    not_purchase_phase: () => "Clues can only be bought in the personal purchase phase",
    clue_not_offered: () => "That clue isn't offered to you",
    clue_already_bought: () => "You already bought that clue",
    purchase_limit: ({ limit }) =>
      limit === 1
        ? "You can only buy one clue or buff per round"
        : `You can only buy ${limit} clues or buffs per round`,
    cannot_afford_clue: () => "You can't afford that clue",
    buff_not_offered: () => "That buff isn't offered to you",
    buff_already_bought: () => "You already bought that buff",
    cannot_afford_buff: () => "You can't afford that buff",
    nothing_to_finish: () => "Nothing to finish right now",
    sealed_over: () => "Sealed bidding is over",
    invalid_sealed_bid: () => "Bid a whole amount, or 0 to pass",
    bid_over_balance: () => "You can't bid more than your money in play (with the box fee)",
    live_not_running: () => "The live auction isn't running",
    already_leader: () => "You are already the highest bidder",
    dropped_out: () => "You dropped out of this auction",
    no_bids_left: ({ limit }) => `You have used all ${limit} of your bids in this auction`,
    bid_too_low: ({ min }, n) => `Bid at least ${n(min)}`,
    leader_cannot_drop: () => "The highest bidder can't drop out",
    final_already_called: () => "The final auction has already been called",
    final_call_unavailable: ({ firstRound }) =>
      `The final auction can be called from round ${firstRound} until the last clue auction`,
    not_playing: () => "You're sitting this game out",
    not_finished: () => "The game isn't over yet",
    not_all_ready: ({ count }) => (count === 1 ? "1 player isn't ready yet" : `${count} players aren't ready yet`),
    out_of_money: () => "You're out of money and can't play the next game",
    invalid_player_id: () => "Invalid player id",
    name_required: () => "Enter a name",
    name_too_long: ({ max }) => `Names can be at most ${max} characters`,
    room_not_found: () => "No game with that code",
    internal: () => "Something went wrong",
  },
  vi: {
    game_started: () => "Trò chơi này đã bắt đầu",
    room_full: ({ max }) => `Phòng đã đầy (${max} người chơi)`,
    host_only_start: () => "Chỉ chủ phòng mới có thể bắt đầu trò chơi",
    not_enough_players: ({ min }) => `Cần ít nhất ${min} người chơi`,
    box_generation_failed: ({ reason }) => `Không tạo được hộp bí ẩn: ${reason}`,
    not_in_game: () => "Bạn không ở trong trò chơi này",
    no_auction: () => "Hiện không có phiên đấu giá nào",
    not_purchase_phase: () => "Chỉ có thể mua manh mối trong giai đoạn mua riêng",
    clue_not_offered: () => "Manh mối này không được mời bán cho bạn",
    clue_already_bought: () => "Bạn đã mua manh mối này rồi",
    purchase_limit: ({ limit }) =>
      limit === 1
        ? "Mỗi vòng bạn chỉ được mua một manh mối hoặc một buff"
        : `Mỗi vòng bạn chỉ được mua tổng cộng ${limit} manh mối hoặc buff`,
    cannot_afford_clue: () => "Bạn không đủ tiền mua manh mối này",
    buff_not_offered: () => "Buff này không được mời bán cho bạn",
    buff_already_bought: () => "Bạn đã mua buff này rồi",
    cannot_afford_buff: () => "Bạn không đủ tiền mua buff này",
    nothing_to_finish: () => "Hiện không có gì để hoàn tất",
    sealed_over: () => "Vòng đặt giá kín đã kết thúc",
    invalid_sealed_bid: () => "Hãy đặt một số tiền nguyên, hoặc 0 để bỏ qua",
    bid_over_balance: () => "Bạn không thể đặt giá cao hơn số tiền đang dùng trong ván (tính cả phí hộp)",
    live_not_running: () => "Phiên đấu giá trực tiếp không diễn ra",
    already_leader: () => "Bạn đang là người trả giá cao nhất",
    dropped_out: () => "Bạn đã rút khỏi phiên đấu giá này",
    no_bids_left: ({ limit }) => `Bạn đã dùng hết ${limit} lượt trả giá trong phiên này`,
    bid_too_low: ({ min }, n) => `Hãy đặt ít nhất ${n(min)}`,
    leader_cannot_drop: () => "Người trả giá cao nhất không thể rút lui",
    final_already_called: () => "Đã có người tranh đấu giá rồi",
    final_call_unavailable: ({ firstRound }) =>
      `Chỉ có thể tranh đấu giá từ vòng ${firstRound} đến trước phiên đấu giá manh mối cuối cùng`,
    not_playing: () => "Bạn không tham gia ván này",
    not_finished: () => "Ván chơi chưa kết thúc",
    not_all_ready: ({ count }) => `Còn ${count} người chơi chưa sẵn sàng`,
    out_of_money: () => "Bạn đã hết tiền nên không thể chơi ván tiếp theo",
    invalid_player_id: () => "Mã người chơi không hợp lệ",
    name_required: () => "Hãy nhập tên",
    name_too_long: ({ max }) => `Tên dài tối đa ${max} ký tự`,
    room_not_found: () => "Không có trò chơi nào với mã này",
    internal: () => "Đã có lỗi xảy ra",
  },
};

export function gameErrorMessage<K extends GameErrorCode>(code: K, params: GameErrorParams[K], locale: Locale): string {
  const message = MESSAGES[locale][code] as (p: GameErrorParams[K], n: (v: number) => string) => string;
  return message(params, (v) => formatNumber(v, locale));
}
