// Reconcile incremental native events with a snapshot received after navigation.
export function createProcessLog(append,clear){
  let uid=null,next=0,entries=new Map();
  return {
    select(value){if(uid!==value){uid=value;next=0;entries=new Map();clear();}},
    accept(batch){
      if(!batch||batch.uid!==uid||!Number.isSafeInteger(batch.start)||batch.start<0)return;
      batch.entries.forEach((entry,index)=>{const seq=batch.start+index;if(seq>=next)entries.set(seq,entry);});
      while(entries.has(next)){append(entries.get(next));entries.delete(next++);}
    },
    get uid(){return uid;}
  };
}
