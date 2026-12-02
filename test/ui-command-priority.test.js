import test from "node:test";
import assert from "node:assert/strict";
import { UiCommandDispatcher } from "../src/core/ui-command-dispatcher.js";
class Peer {static OPEN=1;readyState=1;send(value){this.message=JSON.parse(value);}}
test("native UI is preferred over simulator even if browser connects later",async()=>{
 const service=new UiCommandDispatcher(),native=new Peer(),browser=new Peer();
 service.register(native,{version:"0.88.0",entity_types:["webview"]},{priority:10});
 service.register(browser,{version:"simulator",entity_types:["webview"]});
 const p=service.execute({entity_type:"webview",cmd_id:"open"});
 assert.equal(browser.message,undefined);
 assert.equal(native.message.msg,"entity_command");
 service.receive(native,{msg:"result",req_id:native.message.id,code:200});
 await p;
 service.detach(native);
 const q=service.execute({entity_type:"webview",cmd_id:"open"});
 service.receive(browser,{msg:"result",req_id:browser.message.id,code:200});
 await q;
});
