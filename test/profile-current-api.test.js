import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {PlatformDatabase} from "../src/storage/database.js";
test("profile page creation inserts at a one-based position and group removal removes page references",()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"ucvr-profile-"));
  const db=new PlatformDatabase(dir);
  try {
    db.deletePagesInProfile("default");
    db.createProfilePage({profile_id:"default",page_id:"first",name:"First"});
    db.createProfilePage({profile_id:"default",page_id:"last",name:"Last"});
    db.createProfilePage({profile_id:"default",page_id:"middle",name:"Middle",pos:2});
    assert.deepEqual(db.listPages("default").map(p=>p.id),["first","middle","last"]);
    assert.deepEqual(db.listPages("default").map(p=>p.pos),[1,2,3]);
    db.saveGroup({id:"group",profile_id:"default",name:"Group"});
    db.savePage({id:"middle",items:[{group_id:"group"},{entity_id:"other"}]});
    db.deleteGroup("group");
    assert.deepEqual(db.getPage("middle").items,[{entity_id:"other",pos:0}]);
  } finally {db.db.close();fs.rmSync(dir,{recursive:true,force:true});}
});
