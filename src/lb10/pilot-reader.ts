import schema from './legacy-pilot.json'
import { check, natural, sum, unique } from './catalog'

// Frozen constraints for the unshipped five-shop journal. The live economy
// never reads this table. Keep the original in legacy, even if a purchase
// was discontinued or both legacy hands are holding bouquets.
type Counts=Record<string,number>
type Supply={
 stock:number[]; overflow:number[]; grow:number[]; sow:number[]; pick:number[]; watered:number[]
 dew:number; manual:number; harvests:number
}
type Tray={stems:number[];magic?:number;paper?:string;ribbon?:string;charm?:string;finish?:string;timer:number;job?:string}
type Score=Record<'base'|'tips'|'quick'|'errors'|'ms'|'combo'|'trim',number>
type Shop=Supply & {id:string;coins:number;best:number[];owned:string[];freeWins:number;decorated:boolean}
type Historic={
 version:1;location:number;attempts:number;sun:number;sunMs:number;shops:Shop[]
 known:string[];research:string[];plots:({id:string;age:number}|null)[];crystals:number;stock:Counts;sold:Counts;harvested:Counts
 run?:{id:number;level:number;phase:number;free:boolean;mode:string;rows:Score[];trays:Tray[];display:Tray[];vase?:Tray;
   score:Score;served:number;next:number;checkpoint:{supply:Supply;used:Counts};wrapQueue:number[];seats:{order:number;arrival:number;tip:number|null;bundle?:{first:number;size:number;done:number[]}}[]
   boat:{loaded:number;held:number;ms:number}; combo:number;comboLeft:number;rollMs:number;visits:number;visit?:{id:string;kind:string;step:number};used:Counts}
 result?:{level:number;rows:Score[];bonus:number;extra:number;stars:number}
}

const isScore=(s:Score)=>[s.base,s.tips,s.quick,s.errors,s.ms,s.combo,s.trim].every(x=>natural(x))&&s.combo<=s.quick
const list=(values:unknown[],max:number)=>Array.isArray(values)&&values.length<=max&&unique(values)
function validateSupply(s:Supply,stats:Counts) {
 const groups=[s.stock,s.overflow,s.grow,s.sow,s.pick,s.watered]
 check(groups.every(a=>Array.isArray(a)&&a.length===3&&a.every(x=>Number.isFinite(x)&&x>=0)),'Invalid pilot inventory')
 check(s.stock.every(n=>natural(n,stats.basket))&&s.overflow.every(n=>natural(n,stats.reserve??0))&&natural(s.dew,schema.dew)&&natural(s.manual)&&natural(s.harvests),'Invalid pilot supplies')
}
function progress(p:Historic) {
 let unlocked=true
 for(const [i,shop] of p.shops.entries()) {
  const d=schema.shops[i]
  check(shop.id===d.id&&natural(shop.coins)&&natural(shop.freeWins)&&Array.isArray(shop.best)&&shop.best.length<=d.levels.length&&shop.best.every(x=>natural(x,3)&&x>0),'Invalid pilot shop')
  check(unlocked||(!shop.best.length&&!shop.owned.length&&!shop.coins&&i!==p.location),'Locked pilot shop')
  const owned=d.flowers.filter(x=>x.afterClear<=shop.best.length).map(x=>x.id)
  check(list(shop.owned,d.items.length+1),'Duplicate purchase')
  const stats:Counts=Object.fromEntries(Object.entries(d.start).map(([k,v])=>[k,Number(v)]))
  const retired=i===0&&shop.owned.includes('tray2')
  for(const id of shop.owned){
    if(retired&&id==='tray2'){check(shop.best.length>0,'Obsolete tray purchase');continue}
    const item=d.items.find(x=>x.id===id)
    check(item&&shop.best.length>=item.afterClear&&item.requiresAll.every(x=>owned.includes(x))&&stats[item.stat]===item.before,'Invalid pilot upgrade')
    owned.push(id)
    stats[item.stat]=item.after
  }
  validateSupply(shop,stats)
  check(!shop.decorated||stats.decoration,'Pilot decoration')
  if(i===p.location){
    const r=p.run,result=p.result
    if(result)check(!r&&d.levels[result.level-1]?.length===result.rows.length&&result.rows.every(isScore)&&natural(result.stars,3)&&natural(result.bonus)&&natural(result.extra),'Invalid pilot result')
    if(r){
      const orders=d.levels[r.level-1]?.[r.phase]
      check(orders&&r.id===p.attempts&&r.level<=shop.best.length+1&&['playing','between','failed'].includes(r.mode)&&r.phase===r.rows.length&&r.rows.every(isScore)&&isScore(r.score),'Invalid pilot service')
      check(natural(r.served,orders)&&natural(r.next,orders)&&[r.combo,r.comboLeft,r.rollMs].every(n=>natural(n)),'Invalid pilot queue')
      if(r.visit)check(r.visit.id===r.id+'/'+r.visits&&schema.hybrids.some(h=>h.id===r.visit!.kind)&&natural(r.visit.step,schema.visitMax),'Invalid pilot visitor')
      check(natural(r.boat.loaded,schema.boatSize-1)&&natural(r.boat.held,stats.boatHold??0)&&natural(r.boat.ms),'Invalid boat')
      for(const counts of [r.used,r.checkpoint.used])for(const [id,n] of Object.entries(counts)) {
        const cap=p.research.includes(id)?schema.research.find(x=>x.id===id)?.charges:stats[id]
        check(natural(n,cap??0),'Invalid pilot ability')
      }
      const gates=d.gates.filter(g=>g.level===r.level)
      r.rows.forEach((score,part)=>{
        const goal:Partial<Counts>=gates.find(g=>g.part===part)?.goal??{}
        check(score.quick>=(goal.minQuick??0)&&score.combo>=(goal.minCombo??0)&&score.errors<=(goal.maxErrors??Infinity)&&score.ms<=1000*(goal.maxActiveSec??Infinity),'Invalid completed part')
      })
      validateSupply(r.checkpoint.supply,stats)
      check(r.trays.length===stats.trays+Number(retired)&&r.display.length<=(stats.display??0),'Invalid pilot tray count')
      const holding=[...r.trays,...(r.vase?[r.vase]:[])]
      check(!r.vase?.paper,'Wrapped pilot vase')
      for(const tray of [...holding,...r.display]){
        check(Array.isArray(tray.stems)&&tray.stems.length<=schema.maxStems&&tray.stems.every(x=>natural(x,2))&&natural(tray.timer),'Invalid legacy bouquet')
        check((!tray.paper||schema.materials.paper.includes(tray.paper))&&(!tray.ribbon||schema.materials.ribbon.includes(tray.ribbon))&&(!tray.charm||d.materials.includes(tray.charm))&&(!tray.finish||schema.materials.finish.includes(tray.finish)),'Legacy material')
        check(!tray.job||['rinse','queue','paper','tie'].includes(tray.job),'Invalid legacy job')
      }
      check(list(r.wrapQueue,r.trays.length)&&r.wrapQueue.every(x=>r.trays[x]?.job==='queue')&&r.wrapQueue.length===r.trays.filter(x=>x.job==='queue').length,'Invalid packing line')
      for(const [k,n] of shop.stock.entries()){
        const offBasket=sum(holding.filter(t=>!t.paper).map(t=>t.stems.filter((v,j)=>v===k&&j!==t.magic).length))
        check(n+offBasket<=stats.basket,'Reserved flowers exceed stock')
      }
      const occupied=r.seats.filter(s=>s.order!==-1)
      const group:Partial<Counts>=gates.find(g=>g.part===r.phase)?.bundles??{}
      const assigned=new Set<number>()
      for (const seat of occupied){
        const b=seat.bundle
        check(natural(seat.arrival)&&(seat.tip===null||natural(seat.tip)),'Invalid arrival')
        if(b)check(natural(b.first)&&group[b.first]===b.size&&list(b.done,b.size-1)&&b.done.every(n=>natural(n)&&n>=b.first&&n<b.first+b.size&&n!==seat.order)&&seat.order>=b.first&&seat.order<b.first+b.size,'Invalid bundle')
        for(let ticket=b?.first??seat.order;ticket<(b?.first??seat.order)+(b?.size??1);ticket++){
          check(ticket<r.next&&!assigned.has(ticket),'Duplicate pilot order')
          assigned.add(ticket)
        }
      }
      check(unique(occupied.map(s=>s.order))&&occupied.every(s=>natural(s.order,r.next-1)),'Unknown pilot ticket')
      check(r.next===r.served+sum(occupied.map(s=>s.bundle?s.bundle.size-s.bundle.done.length:1)),'Missing orders')
    }
  }
  unlocked=shop.best.length===d.levels.length
 }
}
function garden(p:Historic) {
 check(list(p.known,schema.hybrids.length)&&p.known.every(id=>schema.hybrids.some(h=>h.id===id))&&list(p.research,schema.research.length),'Unknown pilot garden')
 check(p.plots.length===schema.pots.filter(n=>n<=p.shops[0].best.length).length,'Wrong plot count')
 for(const slot of p.plots)if(slot){
   const h=schema.hybrids.find(x=>x.id===slot.id)
   check(h&&p.known.includes(slot.id)&&natural(slot.age,h.growthClears),'Invalid pilot plot')
 }
 let available=schema.crystals
 // Stock can also contain event items, such as pierPollen and iris.
 for(const map of [p.harvested,p.sold,p.stock])check(map&&Object.values(map).every(n=>natural(n)),'Invalid pilot quantities')
 for(const h of schema.hybrids) {
   const cut=p.harvested[h.id]??0,sold=p.sold[h.id]??0,qty=p.stock[h.id]??0
   const used=schema.hybrids.filter(x=>p.known.includes(x.id)&&x.cross.includes(h.id)).length
   check(natural(cut)&&natural(sold)&&natural(qty)&&cut===sold+qty+used,'Invalid pilot harvest')
   available+=sold*h.crystals+(sold?h.firstSaleExtra:0)
 }
 for(const id of p.research){
    const unlock=schema.research.find(r=>r.id===id)
    check(unlock&&p.sold[unlock.requiresSale]>0&&p.shops[unlock.chapter-1].best.length>=unlock.afterClear,'Invalid pilot research')
    available-=unlock.cost
 }
 check(natural(available)&&p.crystals===available,'Invalid crystal balance')
}
export function readPilot(raw:unknown,slot?:number){
 const {seq,profile:p}=raw as {seq:number;profile:Historic}
 check(natural(seq)&&(slot===undefined||seq%2===slot)&&p?.version===1&&natural(p.attempts)&&natural(p.sun)&&natural(p.sunMs,schema.timer)&&natural(p.location,schema.shops.length-1)&&Array.isArray(p.shops)&&p.shops.length===schema.shops.length,'Invalid pilot header')
 progress(p)
 garden(p)
 const stars=p.shops.flatMap(s=>s.best)
 const refund=p.shops[0].owned.includes('tray2')?schema.retired:0
 const partial=p.run&&!p.run.free&&p.location*schema.shops[0].levels.length+p.run.level===stars.length+1?p.run.phase:0
 return {seq,profile:p,stars,coins:sum(p.shops.map(s=>s.coins))+refund,partial}
}
