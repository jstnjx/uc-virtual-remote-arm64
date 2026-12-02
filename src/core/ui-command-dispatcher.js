// The UI executes commands for web views, never an integration driver.
export class UiCommandDispatcher {
  constructor({timeoutMs=5000}={}) {
    this.timeoutMs=timeoutMs;
    this.clients=new Map();
    this.pending=new Map();
    this.nextId=1;
  }
  supports(type) { return [...this.clients].some(([peer,client])=>peer.readyState===peer.constructor.OPEN&&client.types.has(type)); }
  register(peer,info,{priority=0}={}) {
    if(typeof info?.version!=="string"||!info.version.length||info.version.length>50||!Array.isArray(info.entity_types)) throw Object.assign(new Error("Invalid UI info"),{status:400});
    this.clients.set(peer,{priority,version:info.version,types:new Set(info.entity_types.filter(type=>type==="webview"))});
  }
  nativeVersion() { return [...this.clients].reverse().find(([peer,client])=>peer.readyState===peer.constructor.OPEN&&client.priority>0)?.[1].version || null; }
  detach(peer) {
    const registered=this.clients.delete(peer);
    for(const [id,p] of this.pending) if(p.peer===peer) {
      this.pending.delete(id);clearTimeout(p.timer);p.reject(Object.assign(new Error("UI disconnected"),{status:503}));
    }
    return registered;
  }
  execute(data) {
    const peer=[...this.clients].reverse().sort((a,b)=>b[1].priority-a[1].priority).find(([p,client])=>p.readyState===p.constructor.OPEN&&client.types.has(data.entity_type))?.[0];
    if(!peer) return Promise.reject(Object.assign(new Error("No capable UI connected"),{status:503}));
    const id=this.nextId++;
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{this.pending.delete(id);reject(Object.assign(new Error("UI command timed out"),{status:504}));},this.timeoutMs);
      this.pending.set(id,{peer,timer,resolve,reject});
      try {peer.send(JSON.stringify({kind:"req",id,msg:"entity_command",msg_data:data}));}
      catch(e){clearTimeout(timer);this.pending.delete(id);reject(e);}
    });
  }
  receive(peer,message) {
    const id=Number(message.req_id),p=this.pending.get(id);
    if(!p||p.peer!==peer||message.msg!=="result")return false;
    this.pending.delete(id);clearTimeout(p.timer);
    const status=Number(message.code);
    if(status>=200&&status<300)p.resolve(message.msg_data||{});
    else p.reject(Object.assign(new Error(message.msg_data?.message||"UI rejected command"),{status:status>=400&&status<=599?status:502}));
    return true;
  }
}
