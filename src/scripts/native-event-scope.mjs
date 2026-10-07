// Native listeners outlive a document unless their subscriptions are removed.
export function createEventScope(listen) {
  let closed=false;
  const pending=new Set(),subscriptions=new Set();
  return {
    get closed(){return closed;},
    async on(event,handler){
      if(closed)return;
      const task=(async()=>{
        const remove=await listen(event,payload=>{if(!closed)handler(payload);});
        if(closed)await remove();else subscriptions.add(remove);
      })();
      pending.add(task);
      try{await task;}finally{pending.delete(task);}
    },
    async close(){
      closed=true;
      const removals=[...subscriptions];subscriptions.clear();
      const results=await Promise.allSettled([...pending,...removals.map(remove=>remove())]);
      for(const result of results)if(result.status==='rejected')console.error('Notificaciones:',result.reason);
    }
  };
}
