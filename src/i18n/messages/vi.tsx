// Vietnamese UI text for the game screens: the same keys as en.tsx.
import type { ReactNode } from "react";
import type { Messages } from "./en";
import type { BoxPart } from "@/shared/game-constants";

/** Các phần hộp được bán ở vòng chung kết (mục 7.9): làm nhãn, và trong câu. */
const PART_NAMES: Record<BoxPart, string> = {
  whole: "Cả hộp",
  top: "Nửa trên",
  bottom: "Nửa dưới",
  left: "Nửa trái",
  right: "Nửa phải",
};
const PART_LOWER: Record<BoxPart, string> = {
  whole: "cả hộp",
  top: "nửa trên",
  bottom: "nửa dưới",
  left: "nửa trái",
  right: "nửa phải",
};

export const vi: Messages = {
  common: {
    loading: "Đang tải…",
    backToStart: "Về trang đầu",
    language: "Ngôn ngữ",
    noResponse: "Máy chủ không phản hồi. Nếu bạn vừa sửa mã máy chủ, hãy khởi động lại máy chủ dev (bun run dev).",
    nobody: "Không ai",
    you: "Bạn",
    unknownPlayer: "Người chơi không rõ",
  },
  sound: {
    label: "Âm thanh",
    effects: "Hiệu ứng âm thanh",
    hint: "Trả giá, đồng hồ đếm ngược và lúc mở hộp.",
    volume: "Âm lượng",
  },
  theme: {
    label: "Giao diện",
    effects: "Hiệu ứng",
    effectsHint: "Hạt bay, nền chuyển động và con trỏ theo giao diện.",
    effectsReducedMotion: "Hệ thống của bạn yêu cầu giảm chuyển động nên hạt bay được tắt.",
    names: {
      midnight: { name: "Nửa đêm", tagline: "Chàm và vàng, sao và sao băng" },
      winter: { name: "Mùa đông", tagline: "Pha lê băng, tuyết rơi và sương giá" },
      casino: { name: "Sòng bài", tagline: "Nỉ xanh, vàng và đèn sân khấu" },
      velvet: { name: "Nhung đỏ", tagline: "Đỏ rượu, vàng hồng, cánh hoa rơi" },
      abyss: { name: "Biển sâu", tagline: "Đáy biển, tia sáng và bong bóng" },
      ember: { name: "Than hồng", tagline: "Than đen và tàn lửa bay" },
      moon: { name: "Ánh trăng", tagline: "Trăng tròn, lông vũ bay và cánh hoa xanh" },
    },
  },
  home: {
    title: "Đấu Giá Hộp Bí Ẩn",
    description: (p) => `${p.min}–${p.max} người chơi. Thu thập manh mối, đấu giá hộp bí ẩn, ai nhiều tiền nhất sẽ thắng.`,
    yourName: "Tên của bạn",
    namePlaceholder: "vd: Minh",
    enterNameFirst: "Hãy nhập tên trước",
    create: "Tạo trò chơi",
    bots: "Đối thủ AI",
    botsHint: (max) => `Từ 0 đến ${max}. Mỗi AI chiếm một chỗ và chơi theo cách riêng.`,
    creating: "Đang tạo…",
    joinWithCode: "Hoặc tham gia bằng mã",
    join: "Tham gia",
    connecting: "Đang kết nối tới máy chủ…",
    admin: "Quản trị →",
  },
  room: {
    joinTitle: (code) => `Tham gia trò chơi ${code}`,
    cantJoin: (code) => `Không thể tham gia ${code}`,
    joining: "Đang tham gia…",
    connecting: "Đang kết nối…",
    game: "Trò chơi",
    round: "Vòng",
    final: "Chung kết",
    phase: "Giai đoạn",
    yourMoney: "Tiền của bạn",
    inPlay: (p): ReactNode => (
      <>
        Đang dùng: {p.amount}. Để riêng đến hết ván: {p.reserve} (tối đa {p.cap} mỗi ván).
      </>
    ),
    reconnecting: "Đang kết nối lại",
    leave: "Rời phòng",
    tools: { rules: "Luật chơi", catalog: "Danh mục", collections: "Bộ sưu tập", values: "Giá trị" },
  },
  stages: {
    lobby: "Phòng chờ",
    personal_purchase: "Mua riêng",
    shared_reveal: "Manh mối chung",
    clueAuction: "Đấu giá manh mối",
    boxAuction: "Đấu giá hộp bí ẩn",
    steps: { sealed: "đặt giá kín", reveal: "công bố giá", live: "trực tiếp", result: "kết quả" },
    finished: "Kết thúc",
    abandoned: "Trò chơi bị bỏ",
  },
  buffs: {
    mine: "Buff của bạn",  },
  players: {
    title: (n) => `Người chơi (${n})`,
    connected: "Đang kết nối",
    disconnected: "Mất kết nối",
    youSuffix: " (bạn)",
    host: "Chủ phòng",
    leading: "Dẫn đầu",
    clueCount: (n) => `${n} manh mối`,
    ready: "Sẵn sàng",
    sittingOut: "Không tham gia",
    cluesKnown: "Số manh mối đã biết",
    done: "Xong",
  },
  abandoned: {
    title: "Trò chơi này đã bị bỏ",
    description: "Mọi người đã rời đi, hoặc máy chủ đã khởi động lại.",
  },
  lobby: {
    linkCopied: "Đã sao chép liên kết mời",
    copyFailed: "Không sao chép được: hãy chia sẻ mã phòng",
    title: "Đang chờ người chơi",
    description: (p): ReactNode => <>Chia sẻ mã {p.code} hoặc liên kết bên dưới.</>,
    copy: "Sao chép",
    start: "Bắt đầu trò chơi",
    needMore: (n) => `Cần thêm ${n} người chơi`,
    waitingForHost: "Đang chờ chủ phòng bắt đầu trò chơi…",
  },
  phase: {
    playersReady: (ready, total) => `${ready}/${total} người chơi đã sẵn sàng`,
    waitingForOthers: "Đang chờ người khác…",
    movingOn: "Mọi người đã xong. Sắp sang giai đoạn tiếp…",
  },
  purchase: {
    title: (round) => `Vòng ${round}: mua manh mối hoặc buff`,
    description: (limit) =>
      `Ưu đãi riêng: được mua ${limit === 1 ? "một manh mối hoặc một buff" : `tối đa ${limit}, tính cả manh mối và buff`}.`,
    noOffers: "Không còn manh mối nào để mời bạn.",
    tabs: { clues: "Manh mối", buffs: "Buff" },
    noBuffOffers: "Không có buff nào để mời bạn.",
    buffNote: "Buff thay đổi luật chơi có lợi cho bạn, dù thắng hay thua. Không ai khác biết bạn đã mua cho đến khi mở hộp.",
    free: "Miễn phí",
    purchasesLeft: (left) => `còn ${left} lượt mua`,
    freeLeft: (left) => (left === 1 ? "lượt mua tiếp theo miễn phí" : `${left} lượt mua tiếp theo miễn phí`),
    paid: (amount): ReactNode => <>Đã trả {amount}</>,
    limitReached: "Đã đủ lượt mua",
    done: "Tôi mua xong rồi",
  },
  reveal: {
    title: (round) => `Vòng ${round}: manh mối chung`,
    continue: "Tiếp tục",
  },
  auction: {
    clueTitle: (round) => `Vòng ${round}: đấu giá manh mối`,
    boxTitle: "Vòng chung kết: đấu giá hộp bí ẩn",
    clueLabel: "Đang đấu giá",
    boxDescription: "Người thắng nhận tổng giá trị của hộp.",
    boxPartTitle: (part, index, count) => `Vòng chung kết: ${PART_LOWER[part]} (${index}/${count})`,
    estimateWholeBox: "Cho cả hộp.",
    earlierSale: (p): ReactNode => (
      <>
        {PART_NAMES[p.part]}: {p.name} với giá {p.amount}.
      </>
    ),
    earlierUnsold: (part) => `${PART_NAMES[part]}: không bán được.`,
    nobodyBidPart: (part) => `Không ai đặt giá. ${PART_NAMES[part]} không được bán.`,
    result: (p): ReactNode => (
      <>
        {p.name} thắng với giá {p.amount}.
      </>
    ),
    nobodyBid: (lot) => `Không ai đặt giá. ${lot === "clue" ? "Manh mối vẫn được giữ kín." : "Hộp không được bán."}`,
    sealedHelp: (kind) =>
      kind === "clue" ? "Đặt giá mở đầu bí mật. Bỏ qua là rời khỏi phiên đấu giá này." : "Đặt giá mở đầu bí mật. 0 = bỏ qua.",
    boxFee: (p): ReactNode => (
      <>
        Người thắng trả thêm cho nhà cái phí {p.percent} trên giá thắng. Giá cao nhất bạn có thể đặt: {p.max}.
      </>
    ),
    placeSealed: "Đặt giá kín",
    changeBid: "Đổi giá",
    pass: "Bỏ qua",
    yourSealedBid: "Giá kín của bạn:",
    passed: "bỏ qua",
    currentPrice: "Giá hiện tại",
    highestBidder: "Người trả giá cao nhất",
    noBids: "Chưa có ai trả giá",
    youLead: "Bạn đang trả giá cao nhất.",
    youDroppedOut: "Bạn đã rút khỏi phiên đấu giá này.",
    yourBidsLeft: "Lượt trả giá còn lại",
    bidsLeft: (left: number) => (left === 0 ? "hết lượt" : `còn ${left} lượt`),
    outOfBids: (limit: number) => `Bạn đã dùng hết ${limit} lượt trả giá. Hãy chờ kết quả.`,
    cantAfford: (amount) => `Bạn không đủ tiền cho mức giá tiếp theo (${amount}).`,
    bid: (amount) => `Trả ${amount}`,
    dropOut: "Rút lui",
    orMore: (amount) => `${amount} trở lên`,
    bidAmount: "Trả số tiền này",
    sealedBids: "Các mức giá kín",
    droppedOut: "đã rút lui",
    bidHistory: "Lịch sử trả giá",
    historyCount: (raises) => `${raises} lượt nâng giá`,
    historyOpen: "mở giá",
    historyRaise: "nâng lên",
    historyPass: "rút lui",
  },
  results: {
    youTied: "Bạn đồng hạng nhất!",
    youWin: "Bạn thắng!",
    othersWin: (names) => `${names.join(" và ")} ${names.length > 1 ? "đồng hạng nhất" : "thắng"}!`,
    player: "Người chơi",
    spentOnClues: "Đã chi",
    clues: "Manh mối",
    finalMoney: "Tiền cuối cùng",
    gainLoss: "Lãi / lỗ",
    boxBadge: "hộp",
    partName: (part) => PART_NAMES[part],
    partBadge: (part) => (part === "whole" ? "hộp" : PART_LOWER[part]),
    fundBadge: "quỹ",
    flow: {
      clues: "Manh mối",
      buffs: "Buff",
      boxBids: "Giá thắng hộp",
      boxFees: "Phí ngân hàng",
      boxValue: "Giá trị hộp",
      lossShares: "Chia lỗ nhận được",
      buffBonus: "Tiền từ buff",
      collectionBonus: "Thưởng bộ sưu tập",
      finalCallPenalty: "Phạt tranh đấu giá",
      investmentFund: "Quỹ đầu tư",
    },
    moneyIn: "Tiền vào",
    moneyOut: "Tiền ra",
    nothingMoved: "Không có",
    net: "Lãi / lỗ ván này",
    roi: "Lợi nhuận trên chi tiêu",
    breakdownToggle: (name) => `Chi tiết tiền của ${name}`,
    breakdownHint: "Bấm vào một người chơi để xem tiền của họ đã đi đâu.",
    counts: (p) => `${p.clues} manh mối, ${p.buffs} buff`,
    record: (p) => `Trong phòng này: ${p.games} ván, thắng ${p.wins}`,
    roomRanking: "Bảng xếp hạng phòng",
    roomRankingHint: "Tiền được giữ qua các ván: mọi người đã chơi ở đây, giàu nhất trước.",
    games: "Số ván",
    wins: "Thắng",
    totalProfit: "Tổng lãi / lỗ",
    bestGame: "Ván tốt nhất",
    worstGame: "Ván tệ nhất",
    money: "Tiền",
    satOut: "đứng ngoài",
    investmentFund: (p): ReactNode => (
      <>
        Quỹ đầu tư: {p.total} đã được chi cho manh mối và buff. Phần {p.percent} của quỹ, {p.payout}, thuộc về{" "}
        {p.names.join(" và ")}
        {p.names.length > 1 ? ", chia đều: những người chơi nghèo nhất" : ": người chơi nghèo nhất"} không thắng phần hộp nào.
      </>
    ),
    investmentFundKept: (p): ReactNode => (
      <>
        Quỹ đầu tư: {p.total} đã được chi cho manh mối và buff. Ai cũng thắng một phần hộp, nên toàn bộ quỹ thuộc về
        ngân hàng.
      </>
    ),
    saleWorth: (p): ReactNode => (
      <>
        {PART_NAMES[p.part]}, trị giá {p.worth}:
      </>
    ),
    partUnsold: (part) => `${PART_NAMES[part]}: không ai mua.`,
    newGame: "Trò chơi mới",
    boxTitle: "Hộp bí ẩn",
    boxWorth: (p): ReactNode => (
      <>
        Trị giá {p.total}: {p.count} vật phẩm ({p.items}){p.cash ? ` và ${p.cash} tiền mặt` : ", không có tiền mặt"}.
      </>
    ),
    boxPaid: (p): ReactNode => (
      <>
        {p.name} đã trả {p.amount}, {p.profit ? "lãi" : "lỗ"} {p.diff}.
      </>
    ),
    feePaid: (amount): ReactNode => <>Phí nhà cái: {amount}.</>,
    lossShared: (p): ReactNode => (
      <>
        {p.percent} khoản lỗ ({p.total}) đã được chia: mỗi người chơi khác nhận {p.each}.
      </>
    ),
    revealing: (count, total) => `Đang mở hộp: ${count} / ${total} món`,
    revealDone: (total) => `Đã mở hết ${total} món`,
    revealSkip: "Mở tất cả",
    nobodyBought: "Không ai mua hộp.",
    buffsTitle: "Buff",
    buffsNone: "Không ai mua buff.",
    buffApplying: (title) => `Buff: ${title}`,
    buffAdded: (amount): ReactNode => <>Thêm {amount}</>,
    buffNoTarget: "Không có tác dụng trong ván này",
    buffSaved: (amount): ReactNode => <>Tiết kiệm {amount}</>,
    buffUsed: "Đã dùng",
    buffWasted: "Không có tác dụng: không thắng hộp hay nửa hộp nào",
    buffBonus: (p): ReactNode => (
      <>
        Buff của {p.name} đã thêm {p.amount}.
      </>
    ),
    collectionBonus: (p): ReactNode => (
      <>
        Thưởng bộ sưu tập cho {p.name}: {p.amount}.
      </>
    ),
    collectionApplying: (p) => `Bộ sưu tập: ${p.name} +${p.percent}`,
    collectionsTitle: "Thưởng bộ sưu tập",
    collectionsNone: "Không vật phẩm nào trong hộp thuộc bộ sưu tập.",
    collectionHit: (p) => `${p.unique} vật phẩm khác nhau · +${p.percent}`,
    collectionPartUnsold: "Không bán được: không có thưởng",
    collectionShort: (p) => `${p.unique} trên ${p.min} vật phẩm khác nhau cần có: không có thưởng`,
    finalCallPenalty: (p): ReactNode => (
      <>
        {p.name} đã tranh đấu giá (vòng {p.round}, {p.percent}): {p.amount}.
      </>
    ),
  },
  nextGame: {
    title: "Chơi tiếp",
    description: "Cùng phòng. Mọi người giữ nguyên số tiền.",
    readyCount: (ready, total) => `${ready}/${total} người chơi đã sẵn sàng`,
    ready: "Tôi sẵn sàng",
    notReady: "Chưa sẵn sàng",
    start: "Bắt đầu ván tiếp theo",
    waitingFor: (n) => `Đang chờ ${n} người chơi`,
    waitingForHost: "Đang chờ chủ phòng bắt đầu…",
    outOfMoney: "Bạn đã hết tiền nên không thể chơi ván tiếp theo.",
  },
  sittingOut: {
    title: "Bạn không tham gia ván này",
    description: "Bạn có thể vào ván tiếp theo khi ván này kết thúc.",
  },
  finalCall: {
    title: "Tranh đấu giá",
    button: "Tranh đấu giá",
    notYet: (round) => `Có thể tranh đấu giá từ vòng ${round}.`,
    confirmTitle: "Tranh đấu giá ngay bây giờ?",
    confirmBody: (percent) => `Bạn sẽ trả ${percent} giá trị hộp khi mở hộp. Không thể hoàn tác.`,
    confirm: "Tranh đấu giá",
    cancel: "Huỷ",
    calledTitle: "Đã có người tranh đấu giá",
    called: (p) => `${p.name} đã tranh đấu giá ở vòng ${p.round}. Đấu giá hộp sau giai đoạn này (phạt ${p.percent}).`,
    calledInFinal: (p) => `${p.name} đã tranh đấu giá ở vòng ${p.round} (phạt ${p.percent}).`,
  },
  intel: {
    title: "Những gì bạn biết về hộp",
    noFacts: "Chưa có thông tin. Hãy mua hoặc thắng manh mối.",
    gridLabel: (w, h) => `Hộp bí ẩn ${w}×${h} ô, cùng những gì manh mối của bạn tiết lộ`,
    regionItems: (n) => `${n} vật phẩm`,
    mostValue: (share) => `Giá trị cao nhất · ${share}`,
    sizeUnknown: "chưa rõ kích thước: đây là ô trên cùng bên trái của nó",
    occupiedCell: "ô có vật phẩm",
    emptyCell: "ô trống",
  },
  facts: {
    groups: {
      Value: "Giá trị",
      Cash: "Tiền mặt",
      Items: "Vật phẩm",
      Rarity: "Độ hiếm",
      Categories: "Danh mục",
      Layout: "Bố cục",
      Collections: "Bộ sưu tập",
    },
    items: "Số vật phẩm",
    largeItems: (minArea) => `Vật phẩm từ ${minArea} ô trở lên`,
    worthOver: (threshold) => `Vật phẩm trị giá trên ${threshold}`,
    average: "Giá trị trung bình mỗi vật phẩm",
    topShare: (count) => `Tỷ trọng của ${count} vật phẩm giá trị nhất`,
    itemValue: "Giá trị vật phẩm",
    boxValue: "Giá trị hộp",
    cashValue: "Giá trị tiền mặt",
    cash: "Tiền mặt",
    yes: "Có",
    none: "Không có",
    cashRatio: "Tỷ lệ tiền mặt",
    rarityItems: (r) => `Vật phẩm hạng ${r}`,
    rarityOrBetter: (r) => `Hạng ${r} trở lên`,
    rarityValue: (r) => `Giá trị vật phẩm hạng ${r}`,
    noSuchItems: "Không có",
    itemCount: (n) => `${n} vật phẩm`,
    categoryItems: (c) => `Vật phẩm ${c}`,
    categoryValue: (c) => `Giá trị ${c}`,
    categoriesPresent: "Số danh mục có mặt",
    of: (a, b) => `${a}/${b}`,
    spaceUsed: "Diện tích đã dùng",
    cells: (n, percent) => `${n} ô (${percent})`,
    richestQuarter: "Góc phần tư giá trị nhất",
    collectionItems: (c: string, min: string) => `${c}: vật phẩm khác nhau (cần ${min})`,
  },
  itemTooltip: {
    category: "Danh mục",
    rarity: "Hạng",
    size: "Kích thước",
    value: "Giá trị",
    position: "Vị trí",
    cell: (row, column) => `Hàng ${row}, cột ${column}`,
    unknown: "Chưa rõ",
    estimated: "ước tính",
  },
  stats: {
    title: "Thống kê hộp",
    items: "Số vật phẩm",
    spaceUsed: "Diện tích đã dùng",
    cells: (used, total, percent) => `${used} / ${total} ô (${percent}%)`,
    itemValue: "Giá trị vật phẩm",
    cash: "Tiền mặt",
    noCash: "Không có",
    total: "Tổng giá trị",
    average: "Giá trị trung bình mỗi vật phẩm",
    mostValuable: "Vật phẩm giá trị nhất",
    largest: "Vật phẩm lớn nhất",
    byRarity: "Theo hạng",
    byCategory: "Theo danh mục",
    rarity: "Hạng",
    category: "Danh mục",
    count: "Số lượng",
    value: "Giá trị",
    share: "Tỷ trọng",
  },
  rules: {
    title: "Cách chơi",
    show: "Xem luật chơi",
    hide: "Ẩn luật chơi",
    sections: (p) => [
      {
        title: "Mục tiêu",
        points: [
          `${p.minPlayers}–${p.maxPlayers} người chơi, mỗi người ${p.start}. Ai nhiều tiền nhất khi kết thúc sẽ thắng.`,
          "Chơi tiếp trong cùng phòng thì mọi người giữ nguyên số tiền. Người hết tiền sẽ không tham gia.",
          `Mỗi ván bạn chỉ dùng tối đa ${p.stakeCap}. Phần tiền vượt quá được để riêng đến hết ván: không dùng để mua manh mối, buff hay đặt giá.`,
        ],
      },
      {
        title: "Hộp bí ẩn",
        points: [
          `${p.boxSize ? `Lưới ${p.boxSize.width}×${p.boxSize.height}` : "Một lưới"} chứa vật phẩm ẩn (1×1 đến 4×4), mỗi vật phẩm có danh mục, hạng (C < B < A < S < Z) và giá trị.`,
          "Giá trị vật phẩm = giá trị theo hạng × hệ số danh mục. Hộp có thể có thêm tiền mặt (1–40% giá trị vật phẩm).",
          "Vật phẩm có thể thuộc các bộ sưu tập, mỗi bộ có mức thưởng riêng cho mỗi vật phẩm và số vật phẩm tối thiểu (xem Bộ sưu tập). Khi mở hộp (hoặc nửa hộp), bộ sưu tập có ít nhất số vật phẩm khác nhau tối thiểu trong đó sẽ được thưởng: số vật phẩm đó × mức thưởng mỗi vật phẩm (với 1% mỗi vật phẩm, 3 vật phẩm khác nhau = 3%). Người thắng nhận thêm phần trăm đó trên giá trị các vật phẩm của bộ sưu tập. Vật phẩm thuộc nhiều bộ sưu tập chỉ tính mức thưởng cao nhất.",
        ],
      },
      {
        title: `${p.rounds} vòng manh mối`,
        points: [
          `Mua riêng (${p.purchaseSec} giây): ${p.offers} manh mối và ${p.buffOffers} buff riêng, được mua ${p.purchaseLimit === 1 ? "một trong số đó" : `tối đa ${p.purchaseLimit}`}.`,
          "Buff thay đổi luật chơi có lợi cho bạn, dù thắng hay thua: không mất phí phạt hay phí ngân hàng, nhận một phần giá trị hộp, nhận thêm tiền lỗ, mua miễn phí hoặc mua thêm… Buff được giữ bí mật đến khi mở hộp.",
          "Manh mối chung: miễn phí cho mọi người.",
          "Đấu giá manh mối: chỉ người thắng thấy câu trả lời.",
          `Từ vòng ${p.finalCallFirstRound}, bất kỳ ai cũng có thể "tranh đấu giá" để vào chung kết sớm. Phạt khi mở hộp: ${p.finalCallPenalties.map((x) => `${x.percent} (vòng ${x.round})`).join(", ")} giá trị hộp.`,
        ],
      },
      {
        title: "Đấu giá",
        points: [
          "Đặt giá kín trước (0 = bỏ qua), rồi đấu giá trực tiếp từ mức cao nhất.",
          "Trong đấu giá manh mối, bỏ qua ở vòng giá kín là rời phiên: bạn không được trả giá ở vòng trực tiếp.",
          `Ở vòng trực tiếp của đấu giá manh mối, mỗi người chỉ được trả giá tối đa ${p.clueBidLimit} lần (không tính giá kín).`,
          `Mỗi lần tăng ít nhất ${p.minRaiseClue} (manh mối) hoặc ${p.minRaiseBox} (hộp). Mỗi lần trả giá đặt lại đồng hồ.`,
          "Người trả cao nhất thắng và trả giá đó. Không được đặt quá số tiền mình có.",
        ],
      },
      {
        title: "Đấu giá hộp chung kết",
        points: [
          `Ở vòng đấu giá trực tiếp, mỗi người chỉ được trả giá tối đa ${p.boxBidLimit} lần (không tính giá kín).`,
          "Hộp được cắt làm đôi (ngang hoặc dọc, ngẫu nhiên) và từng nửa được đấu giá lần lượt. Nếu có người tranh đấu giá, cả hộp được bán một lần.",
          "Vật phẩm bị đường cắt đi qua có giá trị = giá trị ÷ (rộng + cao) × số hàng hoặc cột của nó trong nửa đó. Tiền mặt chia đều.",
          `Người thắng trả thêm phí cho nhà cái ngoài giá thắng: ${p.boxFeeHalf} cho mỗi nửa, ${p.boxFeeWhole} cho cả hộp. Giá đặt cộng phí không được vượt quá số tiền của bạn.`,
          `Mỗi người thắng nhận giá trị nửa hộp của mình khi mở hộp, sau phiên đấu giá cuối. Nếu trả quá cao, ${p.lossShare} khoản lỗ (không tính phí) được chia cho những người chơi khác.`,
          `Mọi khoản chi cho manh mối và buff (kể cả đấu giá manh mối) được đưa vào quỹ đầu tư. Khi mở hộp, ${p.fundShare} quỹ thuộc về người chơi nghèo nhất không thắng phần hộp nào.`,
        ],
      },
      {
        title: "Những gì bạn thấy",
        points: ["Câu trả lời manh mối và số tiền đều được giữ kín."],
      },
    ],
  },
  rarityReference: {
    title: "Giá trị vật phẩm theo hạng",
  },
  catalog: {
    title: "Danh mục vật phẩm",
    showItems: "Hiện vật phẩm",
    hideItems: "Ẩn vật phẩm",
    itemCount: (n: number) => `${n} vật phẩm`,
    searchPlaceholder: "Tìm vật phẩm hoặc danh mục",
    clearSearch: "Xoá tìm kiếm",
    noMatches: (q) => `Không có vật phẩm nào khớp với "${q}".`,
    multiplierHint: (x: string) => `Vật phẩm thuộc danh mục này có giá trị ×${x} so với giá trị theo hạng`,
    raritiesHint: (list) => `Chỉ có các độ hiếm: ${list}`,
    fixedPriceHint: "Giá cố định: luôn có giá trị đúng bằng mức này, bất kể độ hiếm (không nhân hệ số danh mục)",
  },
  collections: {
    title: "Bộ sưu tập",
    intro:
      "Bộ sưu tập được thưởng khi hộp (hoặc nửa hộp bạn thắng) có ít nhất số vật phẩm khác nhau tối thiểu của nó: mỗi vật phẩm khác nhau cộng thêm mức thưởng mỗi vật phẩm vào thưởng của bộ sưu tập, tính trên giá trị các vật phẩm của nó khi mở hộp. Vật phẩm thuộc nhiều bộ sưu tập chỉ nhận mức thưởng cao nhất.",
    perItem: (percent) => `+${percent} mỗi vật phẩm`,
    minItems: (min) => `từ ${min} vật phẩm khác nhau`,
    empty: "Ván này không có bộ sưu tập nào.",
    itemCount: (n) => `${n} vật phẩm`,
    maxBonus: (percent) => `tối đa +${percent}`,
    searchPlaceholder: "Tìm bộ sưu tập hoặc vật phẩm",
    noMatches: (q) => `Không có kết quả cho "${q}".`,
    alsoIn: (names) => `Cũng thuộc: ${names}`,
  },
  revealedCollections: {
    title: "Bộ sưu tập từ những gì bạn biết",
    none: "Chưa có vật phẩm nào manh mối của bạn nêu tên thuộc một bộ sưu tập.",
    progress: (found, min) => `${found}/${min}`,
    pays: (percent) => `thưởng +${percent}`,
    needMore: (n) => `cần thêm ${n}`,  },
  estimate: {
    title: "Ước tính giá trị hộp của bạn",
    exact: "Giá trị chính xác.",
    typical: "Một hộp điển hình.",
  },
};
