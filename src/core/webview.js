import crypto from "node:crypto";
import { fieldError, limitReached } from "./api-errors.js";
import { coreEntity } from "./models.js";

export const WEBVIEW_OWNER = "uc_web.main";
const own = (o,k) => Object.hasOwn(o,k);
const plain = v => v && typeof v === "object" && !Array.isArray(v);
const fail = (message,status=400) => { throw Object.assign(new Error(message), {status, code: status === 400 ? "VALIDATION_ERROR" : status === 404 ? "NOT_FOUND" : "UNPROCESSABLE_ENTITY", errorCode: status === 400 ? "VALIDATION_ERROR" : status === 404 ? "NOT_FOUND" : "UNPROCESSABLE_ENTITY"}); };
const defaults = {user_agent:"default",zoom:100,background_color:"#FFFFFF",show_navigation:false,reload_interval:0,device_api:false};
const tokenPattern = /^[!#$%&'*+.^_|~0-9A-Za-z-]+$/;
const keys = new Set(["url","auth","tls","cookies","user_agent","zoom","background_color","show_navigation","reload_interval","buttons","device_api","user"]);
function urlOf(value) {
  let url;
  try { url = new URL(value); } catch { fail("Invalid web view URL"); }
  if (!["http:","https:"].includes(url.protocol) || url.username || url.password || String(value).length > 2048) fail("Web view URL must be HTTP(S), without credentials");
  return url;
}
// Buttons of the Remote 3 in the fullscreen web view with their default action.
// The color buttons exist only on the Remote Two; POWER and VOICE are fixed.
const PASS={action:"pass"}, key=k=>({action:"key",key:k}), fn=f=>({action:"function",function:f});
const defaultButtons=Object.freeze({
  BACK:fn("close"),HOME:fn("home"),
  DPAD_UP:key("ArrowUp"),DPAD_DOWN:key("ArrowDown"),DPAD_LEFT:key("ArrowLeft"),DPAD_RIGHT:key("ArrowRight"),DPAD_MIDDLE:key("Enter"),
  VOLUME_UP:fn("zoom_in"),VOLUME_DOWN:fn("zoom_out"),CHANNEL_UP:fn("page_up"),CHANNEL_DOWN:fn("page_down"),
  MUTE:PASS,PREV:PASS,PLAY:PASS,NEXT:PASS,STOP:PASS,RECORD:PASS,MENU:key("ContextMenu")
});
const remoteTwoButtons=new Set(["RED","GREEN","YELLOW","BLUE"]);
const buttonFunctions=new Set(["zoom_in","zoom_out","zoom_reset","scroll_up","scroll_down","page_up","page_down","top","bottom","back","forward","back_or_close","reload","stop","close","home","toggle_navigation","focus_next","focus_previous","none"]);
const buttonKeys=new Set(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight","Enter","Escape","Backspace","Tab","PageUp","PageDown","Home","End","ContextMenu","BrowserBack","BrowserForward","BrowserRefresh","BrowserStop","BrowserHome","Exit","AudioVolumeUp","AudioVolumeDown","AudioVolumeMute","ChannelUp","ChannelDown","MediaPlayPause","MediaPlay","MediaPause","MediaStop","MediaRecord","MediaRewind","MediaFastForward","MediaTrackPrevious","MediaTrackNext","ColorF0Red","ColorF1Green","ColorF2Yellow","ColorF3Blue"]);
function buttonAction(value) {
  if (!plain(value)) return null;
  const {action}=value;
  if (action==="pass") return own(value,"key")||own(value,"function")?null:{action};
  if (action==="key") return buttonKeys.has(value.key)&&!own(value,"function")?{action,key:value.key}:null;
  if (action==="function") return buttonFunctions.has(value.function)&&!own(value,"key")?{action,function:value.function}:null;
  return null;
}
// `driver`: a driver uses the same definition for all Remote models, buttons of
// another model are ignored.
function mergeButtons(previous={}, patch, field="options.buttons", driver=false) {
  if (patch === null) return undefined;
  if (!plain(patch)) fail("Invalid web view buttons");
  const result = {...previous};
  for (const [key,value] of Object.entries(patch)) {
    const invalid=message=>{throw fieldError(`${field}.${key}`,"INVALID",message);};
    const otherModel=driver&&remoteTwoButtons.has(key);
    if (!own(defaultButtons,key)&&!otherModel) invalid("not a configurable web view button of this Remote");
    if (value === null) { delete result[key]; continue; }
    const action=buttonAction(value);
    if (!action) invalid("invalid button action");
    if (key==="HOME"&&action.action==="pass") invalid("HOME can't be passed to the layer below");
    if (!otherModel) result[key]=action;
  }
  return result;
}
function validateDisplay(o) {
  if (own(o,"zoom") && (!Number.isInteger(o.zoom)||o.zoom<25||o.zoom>400)) fail("Invalid zoom");
  if (own(o,"reload_interval") && (!Number.isInteger(o.reload_interval)||o.reload_interval<0||o.reload_interval>86400||(o.reload_interval>0&&o.reload_interval<10))) fail("Invalid reload interval");
  if (own(o,"show_navigation") && typeof o.show_navigation!=="boolean") fail("Invalid show_navigation");
  if (own(o,"device_api") && typeof o.device_api!=="boolean") fail("Invalid device_api");
  if (own(o,"background_color") && !/^#[0-9a-f]{6}$/i.test(o.background_color)) fail("Invalid background color");
  if (own(o,"user_agent") && !/^[ -~]{1,256}$/.test(o.user_agent)) fail("Invalid user agent");
}
export function mergeWebviewOptions(previous={}, patch={}, editable=true, driver=false) {
  if (!plain(patch)) fail("Invalid web view options");
  const next = structuredClone(previous);
  if (!editable) {
    if (Object.keys(patch).some(k=>k!=="user"&&k!=="editable")) fail("Integration web views only allow user overrides",422);
    if (own(patch,"user")) {
      if (patch.user===null) delete next.user;
      else {
        if (!plain(patch.user)) fail("Invalid user overrides");
        const user = {...next.user};
        for (const [k,v] of Object.entries(patch.user)) {
          if (!["zoom","reload_interval","show_navigation","device_api","buttons"].includes(k)) fail("Invalid user override");
          if (v===null) delete user[k];
          else user[k]=k==="buttons"?mergeButtons(user.buttons,v,"options.user.buttons"):v;
        }
        validateDisplay(user); next.user=user;
      }
    }
    return {...next,editable:false};
  }
  for (const [key,value] of Object.entries(patch)) {
    if (key==="editable") continue;
    if (!keys.has(key)) fail("Unknown web view option");
    if (key==="user") { if (value!==null&&(!plain(value)||Object.keys(value).length)) fail("User web views cannot have overrides"); continue; }
    if (value===null) { delete next[key]; continue; }
    if (key==="buttons") { next.buttons=mergeButtons(next.buttons,value,"options.buttons",driver); continue; }
    if (key==="auth"||key==="cookies"||key==="tls") continue;
    next[key]=value;
  }
  const url=urlOf(next.url);
  const oldOrigin=previous.url?urlOf(previous.url).origin:null;
  if (oldOrigin && oldOrigin!==url.origin) { delete next.auth; delete next.cookies; delete next.tls; }
  if (patch.auth!=null) {
    if (!plain(patch.auth)||!["none","basic","bearer","header"].includes(patch.auth.type)) fail("Invalid web view authentication");
    const a=patch.auth, old=next.auth?.type===a.type?next.auth:{};
    const auth={type:a.type};
    const secret={basic:"password",bearer:"token",header:"header_value"}[a.type];
    if (secret) {
      const value=own(a,secret)?a[secret]:old[secret];
      if (value!==undefined && (typeof value!=="string"||value.length>(secret==="password"?256:4096)||/[\r\n]/.test(value))) fail("Invalid web view credential");
      if (value) auth[secret]=value;
    }
    if (a.type==="basic") { if (typeof a.username!=="string"||a.username.length>256) fail("Invalid username"); auth.username=a.username; }
    if (a.type==="header") {
      const name=a.header_name;
      if (typeof name!=="string"||name.length>64||!tokenPattern.test(name)||/^(host|cookie2?|content-length|content-type|connection|keep-alive|transfer-encoding|upgrade|te|trailer|expect|origin|referer|user-agent|proxy-.*|sec-.*)$/i.test(name)) fail("Invalid authentication header");
      auth.header_name=name;
    }
    next.auth=auth;
  }
  if (patch.tls!=null) {
    if (!plain(patch.tls)) fail("Invalid TLS options");
    const tls={};
    if (own(patch.tls,"certificate_sha256")) {
      if (typeof patch.tls.certificate_sha256!=="string"||!/^(?:[a-f0-9]{2}:?){31}[a-f0-9]{2}$/i.test(patch.tls.certificate_sha256)) fail("Invalid certificate fingerprint");
      tls.certificate_sha256=patch.tls.certificate_sha256;
    }
    if (own(patch.tls,"allow_invalid_certificate")) {
      if (typeof patch.tls.allow_invalid_certificate!=="boolean") fail("Invalid TLS flag");
      tls.allow_invalid_certificate=patch.tls.allow_invalid_certificate;
    }
    next.tls=tls;
  }
  if (patch.cookies!=null) {
    if (!Array.isArray(patch.cookies)||patch.cookies.length>20) fail("Invalid cookies");
    const identity=c=>JSON.stringify([c.name,c.domain||"",c.path||"/"]);
    const stored=new Map((next.cookies||[]).map(c=>[identity(c),c]));
    next.cookies=patch.cookies.map(c=>{
      if (!plain(c)||typeof c.name!=="string"||!tokenPattern.test(c.name)||c.name.length>256) fail("Invalid cookie name");
      const domain=String(c.domain||"").replace(/^\./,"").toLowerCase();
      const host=url.hostname.toLowerCase();
      if (domain && domain!==host && !(domain.includes(".")&&host.endsWith(`.${domain}`)&&!/^[\d.]+$/.test(host))) fail("Cookie domain must be the host of the web view or a parent domain of it");
      if (c.path!==undefined&&(typeof c.path!=="string"||!/^\/[ -:<-~]*$/.test(c.path))) fail("Invalid cookie path");
      const value=own(c,"value")?c.value:stored.get(identity(c))?.value;
      if (typeof value!=="string"||!value||value.length>4096||!/^[\x21\x23-\x2B\x2D-\x3A\x3C-\x5B\x5D-\x7E]+$/.test(value)) fail("Invalid cookie value");
      const result={name:c.name,value,path:c.path||"/",secure:c.secure??(url.protocol==="https:"),http_only:c.http_only??false};
      if (domain) result.domain=domain;
      if (c.expires) { if (!Number.isFinite(Date.parse(c.expires))) fail("Invalid cookie expiration"); result.expires=c.expires; }
      return result;
    });
  }
  if (next.background_color==="") delete next.background_color;
  validateDisplay(next);
  return {...defaults,...next,editable:true};
}
export function normalizeDriverWebviewEntity(entity) {
  if(entity?.entity_type!=="webview")return entity;
  if(!plain(entity.options)) fail("Web view options required");
  if(entity.features?.length)fail("Web view entities have no features");
  const {user:_user,editable:_editable,...options}=entity.options;
  return {...entity,features:[],options:{...mergeWebviewOptions({},options,true,true),editable:false}};
}
export function redactWebviewOptions(options={}) {
  const result=structuredClone(options||{});
  if (plain(result.auth)) for (const secret of ["password","token","header_value"]) {
    if (own(result.auth,secret)) { result.auth["has_"+secret]=Boolean(result.auth[secret]); delete result.auth[secret]; }
  }
  if (Array.isArray(result.cookies)) for (const cookie of result.cookies) if (plain(cookie)&&own(cookie,"value")) {cookie.has_value=Boolean(cookie.value);delete cookie.value;}
  return result;
}
export function redactWebviewPayload(value) {
  if (Array.isArray(value)) return value.map(redactWebviewPayload);
  if (!plain(value)) return value;
  const result=Object.fromEntries(Object.entries(value).map(([k,v])=>[k,redactWebviewPayload(v)]));
  if (result.entity_type==="webview"&&result.options) result.options=redactWebviewOptions(result.options);
  return result;
}
export function webviewKind(entity) {return entity.integration_id===WEBVIEW_OWNER?"USER":"EXTERNAL";}
export function getWebview(platform,id) {
  const e=platform.db.getConfiguredEntity(id);
  if (e?.entity_type!=="webview") fail("Web view not found",404);
  return e;
}
export function publicWebview(entity,overview=false) {
  const value=coreEntity(entity);
  value.options={...redactWebviewOptions(value.options),editable:webviewKind(entity)==="USER"};
  if (overview) value.options={editable:value.options.editable,url:value.options.url};
  return value;
}
export function createWebview(platform,input) {
  const db=platform.db;
  if (!input?.name || !(typeof input.name==="string"?input.name.trim():Object.values(input.name).some(v=>typeof v==="string"&&v.trim()))) fail("Web view name is required");
  if (db.listConfiguredEntities(WEBVIEW_OWNER).filter(e=>e.entity_type==="webview").length>=1000) throw limitReached("At most 1000 user-defined web views can be created");
  const clone=input.clone_from?getWebview(platform,input.clone_from):null;
  if (clone&&webviewKind(clone)!=="USER") fail("Integration web views cannot be cloned",422);
  const options=mergeWebviewOptions(clone?.options||{},input.options||{});
  if (!db.getIntegration(WEBVIEW_OWNER)) db.saveIntegration({id:WEBVIEW_OWNER,driver_id:"uc_web",name:"Web Views",url:"virtual://webview",enabled:false,configured:true,driver_type:"INTERNAL",metadata:{internal:true,hidden:true}});
  const localId=crypto.randomUUID();
  const entity={entity_id:localId,entity_type:"webview",name:input.name,icon:input.icon||"uc:globe",description:input.description,features:[],options,attributes:{state:platform.webviewUiConnected?.()?"ON":"UNAVAILABLE"}};
  db.upsertAvailableEntity(WEBVIEW_OWNER,entity);
  const saved=db.configureEntity(WEBVIEW_OWNER,localId,entity);
  platform.events.publish("entity.created",publicWebview(saved));
  return saved;
}
export function updateWebview(platform,id,input) {
  const e=getWebview(platform,id), editable=webviewKind(e)==="USER";
  const patch={};
  for (const key of ["name","icon","description"]) if (own(input,key)) patch[key]=input[key];
  if (own(input,"options")) patch.options=mergeWebviewOptions(e.options,input.options,editable);
  const saved=platform.db.updateConfiguredEntity(id,patch);
  if (editable) platform.db.upsertAvailableEntity(WEBVIEW_OWNER,{...saved,entity_id:saved.local_id});
  platform.events.publish("entity.change",publicWebview(saved));
  return saved;
}
export async function deleteWebview(platform,id) {
  const entity=getWebview(platform,id);
  if(webviewKind(entity)==="USER") {
    platform.db.removeAvailableEntity(WEBVIEW_OWNER,entity.local_id);
    platform.db.deleteConfiguredEntity(id);
    platform.events.publish("entity.deleted",{entity_id:id,entity_type:"webview"});
  } else {
    await platform.integrations.unconfigureEntity(id);
  }
  for(const page of platform.db.listPages()) {
    const items=page.items.filter(item=>item.entity_id!==id);
    if(items.length===page.items.length)continue;
    const updated=platform.db.savePage({...page,items:items.map((item,pos)=>({...item,pos}))});
    platform.events.publish("profile.change",{event_type:"CHANGE",profile_id:page.profile_id,page_id:page.id,new_state:{page:updated}});
  }
  for(const group of platform.db.listGroups()) {
    const entities=group.entities.filter(item=>(typeof item==="string"?item:item.entity_id||item.id)!==id);
    if(entities.length===group.entities.length)continue;
    const updated=platform.db.saveGroup({...group,entities});
    platform.events.publish("profile.change",{event_type:"CHANGE",profile_id:group.profile_id,group_id:group.id,new_state:{group:updated}});
  }
  for(const activity of platform.db.listActivities()) {
    const ui=activity.options?.user_interface||{};
    const pages=(ui.pages||[]).map(page=>({...page,items:(page.items||[]).filter(item=>item.type!=="webview"||(item.webview?.webview_id||item.webview_id)!==id)}));
    const included=(activity.options?.included_entities||[]).filter(item=>item.entity_id!==id);
    if(included.length===(activity.options?.included_entities||[]).length && pages.every((page,i)=>page.items.length===(ui.pages[i].items||[]).length))continue;
    const updated=platform.db.saveActivity({id:activity.id,options:{...activity.options,included_entities:included,user_interface:{...ui,pages:pages.map(page=>({...page,gridCommands:page.items}))}}});
    platform.events.publish("activity.change",updated);
  }
}
const configDefaults={allow_invalid_certificates:false,color_scheme:"dark",website_data:"keep",buttons:{}};
// The stored settings hold only the changed buttons; a response contains every
// button with its configured or default action.
const storedWebviewConfig=platform=>({...configDefaults,...platform.db.getSetting("webview_config",{})});
const withDefaultButtons=value=>({...value,buttons:structuredClone({...defaultButtons,...value.buttons})});
export function getWebviewConfig(platform) {return withDefaultButtons(storedWebviewConfig(platform));}
export function defaultWebviewConfig() {return withDefaultButtons(configDefaults);}
export function setWebviewConfig(platform,patch) {
  const value=storedWebviewConfig(platform);
  for(const [key,v] of Object.entries(patch||{})) {
    if (!own(configDefaults,key)) fail("Invalid web view setting");
    if(key==="buttons") value.buttons=mergeButtons(value.buttons,v,"buttons")||{};
    else value[key]=v===null?configDefaults[key]:v;
  }
  if(typeof value.allow_invalid_certificates!=="boolean"||!["light","dark"].includes(value.color_scheme)||!["keep","clear_cache_on_close","clear_all_on_close"].includes(value.website_data)) fail("Invalid web view configuration");
  platform.db.setSetting("webview_config",value);
  platform.events.publish("configuration.change",{event_type:"CHANGE",key:"webview",new_state:withDefaultButtons(value)});
  return withDefaultButtons(value);
}
export function webviewButtonPresets() {
  const preset=(id,action,entries)=>({id,buttons:Object.fromEntries(Object.entries(entries).map(([button,v])=>[button,{action,[action==="function"?"function":"key"]:v}]))});
  return [preset("web_view_functions","function",{BACK:"back_or_close",VOLUME_UP:"zoom_in",VOLUME_DOWN:"zoom_out",MUTE:"zoom_reset",CHANNEL_UP:"page_up",CHANNEL_DOWN:"page_down",PREV:"back",NEXT:"forward",PLAY:"reload",STOP:"stop",MENU:"toggle_navigation"}),preset("page_keys","key",{DPAD_UP:"ArrowUp",DPAD_DOWN:"ArrowDown",DPAD_LEFT:"ArrowLeft",DPAD_RIGHT:"ArrowRight",DPAD_MIDDLE:"Enter",BACK:"Escape",VOLUME_UP:"AudioVolumeUp",VOLUME_DOWN:"AudioVolumeDown",MUTE:"AudioVolumeMute",CHANNEL_UP:"ChannelUp",CHANNEL_DOWN:"ChannelDown",PREV:"MediaTrackPrevious",NEXT:"MediaTrackNext",PLAY:"MediaPlayPause",STOP:"MediaStop",RECORD:"MediaRecord",MENU:"ContextMenu"})];
}
