import test from "node:test";
import assert from "node:assert/strict";
import {normalizeDriverWebviewEntity,redactWebviewOptions} from "../src/core/webview.js";
import {mergeDriverOptions} from "../src/core/entity-options.js";
test("valid driver web view definitions preserve user overrides on secret rotation",()=>{
 const original=normalizeDriverWebviewEntity({entity_type:"webview",entity_id:"stream",options:{url:"http://example.test/",auth:{type:"header",header_name:"X-API-Key",header_value:"initial"},user:{zoom:50}}});
 assert.equal(original.options.editable,false);
 assert.equal(original.options.user,undefined);
 const next=normalizeDriverWebviewEntity({...original,options:{url:"http://example.test/",auth:{type:"header",header_name:"X-API-Key",header_value:"rotated"}}});
 const updated=mergeDriverOptions({...original.options,user:{zoom:90}},next.options,"webview");
 assert.equal(updated.auth.header_value,"rotated");
 assert.equal(updated.user.zoom,90);
 assert.equal(redactWebviewOptions(updated).auth.header_value,undefined);
 assert.throws(()=>normalizeDriverWebviewEntity({entity_type:"webview",options:{url:"file:///etc/passwd"}}),{status:400});
 assert.throws(()=>normalizeDriverWebviewEntity({entity_type:"webview",options:{url:"http://example.test",auth:{type:"basic"}}}),{status:400});
});
