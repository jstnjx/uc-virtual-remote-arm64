import test from "node:test";
import assert from "node:assert/strict";
import {mergeWebviewOptions,redactWebviewPayload,redactWebviewOptions} from "../src/core/webview.js";
import {WS_REST_MESSAGES} from "../src/core/websocket-rest-bridge.js";
test("web view credentials are retained on update and removed from public responses",()=>{
  const initial=mergeWebviewOptions({}, {url:"https://example.test/",auth:{type:"bearer",token:"test-token"},cookies:[{name:"layout",value:"test-value"}]});
  const updated=mergeWebviewOptions(initial,{auth:{type:"bearer"},cookies:[{name:"layout"}]});
  assert.equal(updated.auth.token,"test-token");
  assert.equal(updated.cookies[0].value,"test-value");
  const publicOptions=redactWebviewOptions(updated);
  assert.equal(publicOptions.auth.has_token,true);
  assert.equal(publicOptions.cookies[0].has_value,true);
  assert.ok(!JSON.stringify(redactWebviewPayload({entity_type:"webview",options:updated})).includes("test-token"));
  assert.ok(!JSON.stringify(publicOptions).includes("test-value"));
  const moved=mergeWebviewOptions(updated,{url:"https://other.test/"});
  assert.equal(moved.auth,undefined);
  assert.equal(moved.cookies,undefined);
});
test("reject invalid URL, header and integration option edits",()=>{
  assert.throws(()=>mergeWebviewOptions({}, {url:"javascript:alert(1)"}),{status:400});
  assert.throws(()=>mergeWebviewOptions({}, {url:"https://example.test/",auth:{type:"header",header_name:"Host",header_value:"x"}}),{status:400});
  assert.throws(()=>mergeWebviewOptions({url:"https://example.test/"},{url:"https://other.test/"},false),{status:422});
  assert.equal(mergeWebviewOptions({url:"https://example.test/"},{user:{zoom:50}},false).user.zoom,50);
});
test("web view messages bridge to the REST routes",()=>{
  assert.equal(WS_REST_MESSAGES.create_webview.path,"/webviews");
  assert.equal(WS_REST_MESSAGES.update_webview.method,"PATCH");
  assert.equal(WS_REST_MESSAGES.get_webview_button_presets.path,"/cfg/webview/button_presets");
});
