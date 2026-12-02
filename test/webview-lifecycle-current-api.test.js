import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {PlatformDatabase} from "../src/storage/database.js";
import {CoreWebSocketFacade} from "../src/core/websocket-facade.js";
import {createWebview, updateWebview, deleteWebview, publicWebview} from "../src/core/webview.js";
import {EventBus} from "../src/core/event-bus.js";
test("web view persistence, clone secrets, cleanup and shared dispatch",async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"ucvr-webview-"));
 const db=new PlatformDatabase(dir);
 const platform={db,events:new EventBus(),coreToken:"native-test-token"};
 try{
   const first=new CoreWebSocketFacade(platform),second=new CoreWebSocketFacade(platform);
   assert.equal(first.uiCommands,second.uiCommands);
   const entity=createWebview(platform,{name:{en:"Dashboard"},options:{url:"https://example.test/",auth:{type:"bearer",token:"test-secret"}}});
   assert.match(entity.entity_id,/^uc_web\.main\./);
   assert.equal(publicWebview(entity).options.auth.has_token,true);
   assert.equal(publicWebview(entity).options.auth.token,undefined);
   const clone=createWebview(platform,{name:{en:"Copy"},clone_from:entity.entity_id});
   assert.equal(clone.options.auth.token,"test-secret");
   updateWebview(platform,entity.entity_id,{options:{zoom:80}});
   assert.equal(db.getConfiguredEntity(entity.entity_id).options.zoom,80);
   db.savePage({id:"home",items:[{entity_id:entity.entity_id}]});
   db.saveGroup({id:"web-group",name:"Web group",entities:[entity.entity_id]});
   await deleteWebview(platform,entity.entity_id);
   assert.equal(db.getConfiguredEntity(entity.entity_id),null);
   assert.deepEqual(db.getPage("home").items,[]);
   assert.deepEqual(db.getGroup("web-group").entities,[]);
   assert.equal(db.getConfiguredEntity(clone.entity_id).options.auth.token,"test-secret");
 }finally{db.db.close();fs.rmSync(dir,{recursive:true,force:true});}
});
