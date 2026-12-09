// Vietnamese UI text for the game screens: the same keys as en.tsx.
import type { ReactNode } from "react";
import type { Messages } from "./en";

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
  home: {
    title: "Đấu Giá Hộp Bí Ẩn",
    description: (p) =>
      `${p.min}–${p.max} người chơi, mỗi người ${p.money}. Thu thập manh mối qua 4 vòng, rồi đấu giá hộp bí ẩn. Người giàu nhất khi kết thúc sẽ thắng.`,
    yourName: "Tên của bạn",
    namePlaceholder: "vd: Minh",
    enterNameFirst: "Hãy nhập tên trước",
    create: "Tạo trò chơi",
    creating: "Đang tạo…",
    joinWithCode: "Hoặc tham gia bằng mã",
    join: "Tham gia",
    connecting: "Đang kết nối tới máy chủ…",
    admin: "Quản trị →",
  },
  room: {
    joinTitle: (code) => `Tham gia trò chơi ${code}`,
    joinDescription: "Chọn tên mà những người chơi khác sẽ thấy.",
    cantJoin: (code) => `Không thể tham gia ${code}`,
    joining: "Đang tham gia…",
    connecting: "Đang kết nối…",
    game: "Trò chơi",
    round: "Vòng",
    final: "Chung kết",
    phase: "Giai đoạn",
    yourMoney: "Tiền của bạn",
    reconnecting: "Đang kết nối lại",
    leave: "Rời phòng",
  },
  stages: {
    lobby: "Phòng chờ",
    personal_purchase: "Mua manh mối riêng",
    shared_reveal: "Manh mối chung",
    clueAuction: "Đấu giá manh mối",
    boxAuction: "Đấu giá hộp bí ẩn",
    steps: { sealed: "đặt giá kín", reveal: "công bố giá", live: "trực tiếp", result: "kết quả" },
    finished: "Kết thúc",
    abandoned: "Trò chơi bị bỏ",
  },
  players: {
    title: (n) => `Người chơi (${n})`,
    connected: "Đang kết nối",
    disconnected: "Mất kết nối",
    youSuffix: " (bạn)",
    host: "Chủ phòng",
    leading: "Dẫn đầu",
    clueCount: (n) => `${n} manh mối`,
    cluesKnown: "Số manh mối đã biết",
    done: "Xong",
  },
  clueList: {
    title: (n) => `Manh mối của bạn (${n})`,
    description: "Chỉ bạn thấy được các câu trả lời này.",
    empty: "Chưa có manh mối nào.",
    round: (n) => `Vòng ${n}`,
    source: { purchase: "Đã mua", shared: "Chung", auction: "Thắng đấu giá" },
  },
  abandoned: {
    title: "Trò chơi này đã bị bỏ",
    description: "Mọi người đã rời đi, hoặc máy chủ đã khởi động lại.",
  },
  lobby: {
    linkCopied: "Đã sao chép liên kết mời",
    copyFailed: "Không sao chép được: hãy chia sẻ mã phòng",
    title: "Đang chờ người chơi",
    description: (p): ReactNode => (
      <>
        Chia sẻ mã {p.code} hoặc liên kết mời. {p.min}–{p.max} người chơi.
      </>
    ),
    copy: "Sao chép",
    rules: [
      "4 vòng. Mỗi vòng: mua manh mối riêng, xem một manh mối chung, rồi đấu giá thêm một manh mối.",
      "Mỗi phiên đấu giá bắt đầu bằng đặt giá kín. Sau đó mọi mức giá được công bố, và phiên đấu giá trực tiếp mở từ mức cao nhất.",
      "Cuối cùng mọi người đấu giá hộp bí ẩn. Người thắng trả giá đã đặt và nhận giá trị của hộp.",
      "Người giàu nhất khi kết thúc sẽ thắng.",
    ],
    start: "Bắt đầu trò chơi",
    needMore: (n) => `Cần thêm ${n} người chơi`,
    waitingForHost: "Đang chờ chủ phòng bắt đầu trò chơi…",
  },
  phase: {
    playersReady: (ready, total) => `${ready}/${total} người chơi đã sẵn sàng`,
    waitingForOthers: "Đang chờ người khác…",
  },
  purchase: {
    title: (round) => `Vòng ${round}: mua manh mối`,
    description: (limit) =>
      `Những manh mối này chỉ dành cho bạn. Vòng này bạn được mua ${limit === 1 ? "một" : `tối đa ${limit}`} manh mối; chỉ bạn thấy câu trả lời.`,
    noOffers: "Không còn manh mối nào để mời bạn.",
    paid: (amount): ReactNode => <>Đã trả {amount}</>,
    limitReached: "Đã đủ lượt mua",
    buyFor: (amount): ReactNode => <>Mua với giá {amount}</>,
    done: "Tôi mua xong rồi",
  },
  reveal: {
    title: (round) => `Vòng ${round}: manh mối chung`,
    description: "Mọi người chơi đều nhận manh mối này miễn phí.",
    continue: "Tiếp tục",
  },
  auction: {
    clueTitle: (round) => `Vòng ${round}: đấu giá manh mối`,
    boxTitle: "Vòng chung kết: đấu giá hộp bí ẩn",
    clueDescription: (title): ReactNode => <>Đang đấu giá: {title}. Chỉ người thắng thấy câu trả lời.</>,
    boxDescription: (p) =>
      `Hộp ${p.width}×${p.height} cùng mọi thứ bên trong. Người thắng trả giá đã đặt và nhận tổng giá trị của hộp (vật phẩm và tiền mặt). Nếu họ trả cao hơn giá trị hộp, ${p.lossShare} khoản lỗ được chia đều cho những người chơi khác.`,
    result: (p): ReactNode => (
      <>
        {p.name} thắng với giá {p.amount}.
      </>
    ),
    nobodyBid: (lot) => `Không ai đặt giá. ${lot === "clue" ? "Manh mối vẫn được giữ kín." : "Hộp không được bán."}`,
    sealedHelp:
      "Gửi một mức giá mở đầu bí mật. Khi mọi người đã đặt giá (hoặc hết giờ), tất cả mức giá được công bố và phiên đấu giá trực tiếp mở từ mức cao nhất. Đặt 0 để bỏ qua.",
    placeSealed: "Đặt giá kín",
    changeBid: "Đổi giá",
    pass: "Bỏ qua",
    yourSealedBid: "Giá kín của bạn:",
    passed: "bỏ qua",
    currentPrice: "Giá hiện tại",
    highestBidder: "Người trả giá cao nhất",
    noBids: "Chưa có ai trả giá",
    youLead: "Bạn đang trả giá cao nhất. Mỗi lần trả giá mới sẽ đặt lại đồng hồ đếm ngược.",
    youDroppedOut: "Bạn đã rút khỏi phiên đấu giá này.",
    cantAfford: (amount) => `Bạn không đủ tiền cho mức giá tiếp theo (${amount}).`,
    bid: (amount) => `Trả ${amount}`,
    dropOut: "Rút lui",
    orMore: (amount) => `${amount} trở lên`,
    bidAmount: "Trả số tiền này",
    sealedBids: "Các mức giá kín",
    droppedOut: "đã rút lui",
  },
  results: {
    youTied: "Bạn đồng hạng nhất!",
    youWin: "Bạn thắng!",
    othersWin: (names) => `${names.join(" và ")} ${names.length > 1 ? "đồng hạng nhất" : "thắng"}!`,
    description: (start) =>
      `Số tiền cuối cùng, sau khi mua manh mối và đấu giá hộp. Lãi / lỗ được tính so với số tiền ban đầu ${start}.`,
    player: "Người chơi",
    spentOnClues: "Chi cho manh mối",
    clues: "Manh mối",
    finalMoney: "Tiền cuối cùng",
    gainLoss: "Lãi / lỗ",
    boxBadge: "hộp",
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
    lossShared: (p): ReactNode => (
      <>
        {p.percent} khoản lỗ ({p.total}) đã được chia: mỗi người chơi khác nhận {p.each}.
      </>
    ),
    nobodyBought: "Không ai mua hộp.",
  },
  intel: {
    title: "Những gì bạn biết về hộp",
    description: "Chỉ dựa trên manh mối của bạn. Số thứ tự khớp với danh sách manh mối; rê chuột lên để làm nổi bật.",
    noFacts:
      "Chưa có thông tin nào. Hãy mua hoặc thắng manh mối: câu trả lời sẽ hiện ở đây, và manh mối về vị trí sẽ được vẽ lên hộp.",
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
  },
  itemTooltip: {
    category: "Danh mục",
    rarity: "Hạng",
    size: "Kích thước",
    value: "Giá trị",
    position: "Vị trí",
    cell: (row, column) => `Hàng ${row}, cột ${column}`,
    unknown: "Chưa rõ",
    fromClues: "Từ manh mối của bạn:",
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
          `${p.minPlayers}–${p.maxPlayers} người chơi, mỗi người bắt đầu với ${p.start}. Người có nhiều tiền nhất khi kết thúc sẽ thắng; bằng tiền thì đồng hạng.`,
          "Tiền chi cho manh mối sẽ mất, vì vậy chỉ mua những gì giúp bạn đấu giá hộp tốt hơn.",
        ],
      },
      {
        title: "Hộp bí ẩn",
        points: [
          `Một lưới ${p.boxWidth}×${p.boxHeight} chứa các vật phẩm ẩn. Mỗi vật phẩm chiếm từ 1×1 đến 4×4 ô, có danh mục, hạng (C < B < A < S < Z) và giá trị.`,
          `Giá trị vật phẩm là giá trị gốc nằm trong khoảng của hạng (xem "Giá trị vật phẩm theo hạng"), nhân với hệ số của danh mục (xem "Danh mục vật phẩm"). Ví dụ, danh mục ×1,5 khiến vật phẩm của nó có giá trị cao hơn 50%.`,
          "Hộp cũng có thể chứa tiền mặt: từ 1% đến 40% tổng giá trị vật phẩm. Giá trị hộp là vật phẩm cộng tiền mặt.",
        ],
      },
      {
        title: `${p.rounds} vòng manh mối`,
        points: [
          `Mua riêng (${p.purchaseSec} giây): bạn nhận ${p.offers} manh mối được mời bán riêng và được mua ${p.purchaseLimit === 1 ? "một" : `tối đa ${p.purchaseLimit}`} trong số đó. Mua xong là bạn hoàn tất giai đoạn.`,
          "Manh mối chung: mọi người chơi nhận cùng một manh mối miễn phí.",
          "Đấu giá manh mối: một manh mối được đem ra đấu giá; chỉ người thắng thấy câu trả lời.",
          "Mỗi giai đoạn có đồng hồ đếm ngược và kết thúc sớm khi mọi người đã xong.",
        ],
      },
      {
        title: "Đấu giá",
        points: [
          `Đặt giá kín (${p.clueSealedSec} giây cho manh mối, ${p.boxSealedSec} giây cho hộp): mọi người bí mật đặt giá, hoặc bỏ qua bằng 0.`,
          "Mọi mức giá kín được công bố, rồi phiên đấu giá trực tiếp mở từ mức cao nhất; bằng giá thì ai đặt trước được ưu tiên.",
          `Đấu giá trực tiếp: mỗi lần trả giá tăng ít nhất ${p.minRaiseClue} (manh mối) hoặc ${p.minRaiseBox} (hộp). Mỗi lần trả giá đặt lại đồng hồ (${p.clueLiveSec} / ${p.boxLiveSec} giây). Đã rút lui thì không quay lại được.`,
          "Khi hết giờ, người trả giá cao nhất thắng và trả đúng giá đó. Bạn không bao giờ được đặt giá cao hơn số tiền mình có.",
        ],
      },
      {
        title: "Đấu giá hộp chung kết",
        points: [
          "Người thắng trả giá đã đặt và nhận toàn bộ giá trị của hộp (vật phẩm và tiền mặt).",
          `Nếu người thắng trả cao hơn giá trị hộp, ${p.lossShare} khoản lỗ được chia đều cho những người chơi khác.`,
          "Sau đó hộp được mở và số tiền cuối cùng quyết định người thắng.",
        ],
      },
      {
        title: "Những gì bạn thấy",
        points: [
          "Câu trả lời của manh mối là bí mật: bạn chỉ thấy manh mối mình đã mua, thắng hoặc được chia sẻ. Người khác chỉ biết bạn có bao nhiêu manh mối.",
          "Khung hộp của bạn vẽ mọi vị trí đã được tiết lộ lên lưới, và phần ước tính cho biết khoảng giá trị khả dĩ của hộp dựa trên manh mối của bạn.",
          "Số tiền của mỗi người được giữ kín cho đến khi kết thúc.",
        ],
      },
    ],
  },
  rarityReference: {
    title: "Giá trị vật phẩm theo hạng",
    description: "Giá trị gốc của vật phẩm nằm trong khoảng của hạng đó, rồi được nhân với hệ số của danh mục (xem \"Danh mục vật phẩm\").",
  },
  catalog: {
    title: "Danh mục vật phẩm",
    description: "Các vật phẩm mà mỗi danh mục có thể chứa, và hệ số giá trị của danh mục: vật phẩm có giá trị bằng giá trị theo hạng × hệ số.",
    showItems: "Hiện vật phẩm",
    hideItems: "Ẩn vật phẩm",
    itemCount: (n: number) => `${n} vật phẩm`,
    multiplierHint: (x: string) => `Vật phẩm thuộc danh mục này có giá trị ×${x} so với giá trị theo hạng`,
  },
  estimate: {
    title: "Ước tính giá trị hộp của bạn",
    exact: "Manh mối của bạn cho biết chính xác giá trị.",
    typical: "Một hộp điển hình. Manh mối về giá trị sẽ giúp thu hẹp khoảng này.",
    basedOn: (n) => `Dựa trên ${n} manh mối của bạn. Càng nhiều manh mối, khoảng ước tính càng hẹp.`,
  },
};
