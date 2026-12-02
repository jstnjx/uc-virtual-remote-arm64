import test from "node:test";
import assert from "node:assert/strict";
import {UiCommandDispatcher} from "../src/core/ui-command-dispatcher.js";
class Peer {
  static OPEN=1;
  readyState=1;
  send(value){this.message=JSON.parse(value);}
}
test("routes commands only to a registered UI and waits for acknowledgement",async()=>{
  const service=new UiCommandDispatcher({timeoutMs:100});
  await assert.rejects(service.execute({entity_type:"webview",cmd_id:"open"}),{status:503});
  const peer=new Peer(),other=new Peer();
  service.register(peer,{version:"0.88.0",entity_types:["webview"]});
  const pending=service.execute({entity_type:"webview",cmd_id:"open",entity_id:"web"});
  assert.equal(peer.message.msg,"entity_command");
  const ack={kind:"resp",req_id:peer.message.id,msg:"result",code:200,msg_data:{ok:true}};
  assert.equal(service.receive(other,ack),false);
  assert.equal(service.receive(peer,ack),true);
  assert.deepEqual(await pending,{ok:true});
  const disconnected=service.execute({entity_type:"webview",cmd_id:"reload"});
  service.detach(peer);
  await assert.rejects(disconnected,{status:503});
});
