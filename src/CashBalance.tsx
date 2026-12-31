type CashMovement = {date: string; amount: number};
type CardWithdrawal = {date: string; amount: number; confirmed: boolean};

function calculateCash(movements: CashMovement[], cards: CardWithdrawal[], today: string) {
 const cutoff = new Date(today + 'T00:00:00Z');
 cutoff.setUTCDate(cutoff.getUTCDate() + 30);
 const through = cutoff.toISOString().slice(0, 10);
 const recorded = movements.reduce((total, movement) =>
  movement.date <= today ? total + movement.amount : total, 0);
 const paidCards = cards.reduce((total, card) =>
  card.confirmed && card.date <= today ? total + card.amount : total, 0);
 const scheduled = movements.reduce((total, movement) =>
  movement.amount < 0 && movement.date > today && movement.date <= through ? total - movement.amount : total, 0);
 const pendingCards = cards.reduce((total, card) =>
  !card.confirmed && card.date <= through ? total + card.amount : total, 0);
 const balance = recorded - paidCards;
 const reserved = scheduled + pendingCards;
 return {balance, reserved, available:balance - reserved};
}

const won = (amount: number) => amount.toLocaleString('ko-KR') + '원';

export default function CashBalance({movements,cards,today,transactionsReady}: {
 movements: CashMovement[];
 cards: CardWithdrawal[];
 today: string;
 transactionsReady: boolean;
}) {
 const amounts = transactionsReady ? calculateCash(movements,cards,today) : null;
 return <section className="panel recent">
  <div className="panel-head"><h2>현금 통장</h2></div>
  {amounts ? <>
   <div className="budget-stat"><span>가계부 기준 현금 잔액</span><b>{won(amounts.balance)}</b></div>
   <div className="budget-stat"><span>예정 지출로 남겨둘 돈</span><b>{won(amounts.reserved)}</b></div>
   <div className="budget-stat"><span>쓸 수 있는 현금</span><b>{won(amounts.available)}</b></div>
   <p className="muted">오늘까지 기록한 입출금과 이 기기의 카드 출금 확인을 합산해요.</p>
  </> : <p className="muted">거래를 불러오는 중이에요.</p>}
 </section>;
}
