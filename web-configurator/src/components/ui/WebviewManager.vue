<script setup lang="ts">
import { ref } from "vue";
import ApiConnection from "@/api";
import ScrollableEditorModal from "@/components/ui/ScrollableEditorModal.vue";
type Options = { url?: string; editable?: boolean; auth?: Record<string, unknown>; tls?: Record<string, unknown>; cookies?: Record<string, unknown>[]; zoom?: number; background_color?: string; user_agent?: string; reload_interval?: number; show_navigation?: boolean; device_api?: boolean; user?: Record<string, unknown>; buttons?: Record<string, unknown> };
type Webview = { entity_id: string; name: Record<string,string>; options: Options };
const open=ref(false), busy=ref(false), error=ref(""), items=ref<Webview[]>([]);
const selected=ref<Webview|null>(null), name=ref(""), url=ref(""), authType=ref("none"), username=ref(""), headerName=ref(""), secret=ref(""), fingerprint=ref(""), allowInvalid=ref(false), zoom=ref(100), reload=ref(0), navigation=ref(false), deviceApi=ref(false), color=ref("#FFFFFF"), agent=ref("default"), cookies=ref("[]"), buttons=ref("{}"), globalButtons=ref("{}"), globalInvalid=ref(false), scheme=ref("dark"), websiteData=ref("keep"), globalOpen=ref(false);
const rest=ApiConnection.rest();
async function action(work:()=>Promise<void>){busy.value=true;error.value="";try{await work();}catch(e){const x=e as {response?:{data?:{message?:string}};message?:string};error.value=x.response?.data?.message||x.message||"Request failed";}finally{busy.value=false;}}
async function load(){const results:Webview[]=[]; for(let page=1;page<=10;page++){const res=await rest.request<Webview[]>({url:"/api/webviews",params:{page,limit:100}});results.push(...res.data);if(res.data.length<100)break;}items.value=results;}
function reset(){selected.value=null;name.value="";url.value="";authType.value="none";username.value="";headerName.value="";secret.value="";fingerprint.value="";allowInvalid.value=false;zoom.value=100;reload.value=0;navigation.value=false;deviceApi.value=false;color.value="#FFFFFF";agent.value="default";cookies.value="[]";buttons.value="{}";}
async function toggle(){if(open.value)return;globalOpen.value=false;reset();open.value=true;await action(load);}
function close(){open.value=false;globalOpen.value=false;error.value="";}
async function edit(id:string){await action(async()=>{const {data}=await rest.request<Webview>({url:"/api/webviews/"+encodeURIComponent(id)});const o=data.options;selected.value=data;name.value=data.name?.en||Object.values(data.name||{})[0]||"";url.value=o.url||"";authType.value=String(o.auth?.type||"none");username.value=String(o.auth?.username||"");headerName.value=String(o.auth?.header_name||"");secret.value="";fingerprint.value=String(o.tls?.certificate_sha256||"");allowInvalid.value=Boolean(o.tls?.allow_invalid_certificate);zoom.value=Number(o.user?.zoom??o.zoom??100);reload.value=Number(o.user?.reload_interval??o.reload_interval??0);navigation.value=Boolean(o.user?.show_navigation??o.show_navigation);deviceApi.value=Boolean(o.device_api);color.value=o.background_color||"#FFFFFF";agent.value=o.user_agent||"default";cookies.value=JSON.stringify(o.cookies||[],null,2);buttons.value=JSON.stringify(o.editable===false?o.user?.buttons||{}:o.buttons||{},null,2);});}
async function save(){await action(async()=>{const external=selected.value?.options.editable===false;
const display={zoom:zoom.value,reload_interval:reload.value,show_navigation:navigation.value,buttons:JSON.parse(buttons.value)};
const auth:Record<string,unknown>={type:authType.value};
if(authType.value==="basic")auth.username=username.value;
if(authType.value==="header")auth.header_name=headerName.value;
if(secret.value)auth[authType.value==="basic"?"password":authType.value==="bearer"?"token":"header_value"]=secret.value;
const options=external?{user:display}:{...display,url:url.value,auth,tls:{...(fingerprint.value?{certificate_sha256:fingerprint.value}:{}),allow_invalid_certificate:allowInvalid.value},cookies:JSON.parse(cookies.value),device_api:deviceApi.value,background_color:color.value,user_agent:agent.value};
const {data}=await rest.request<Webview>({url:"/api/webviews"+(selected.value?"/"+encodeURIComponent(selected.value.entity_id):""),method:selected.value?"PATCH":"POST",data:{name:{en:name.value},options}});
await load();reset();await edit(data.entity_id);});}
async function remove(){if(!selected.value||!window.confirm("Delete this web view?"))return;await action(async()=>{await rest.request({url:"/api/webviews/"+encodeURIComponent(selected.value!.entity_id),method:"DELETE"});reset();await load();});}
async function clone(){if(!selected.value)return;await action(async()=>{const {data}=await rest.request<Webview>({url:"/api/webviews",method:"POST",data:{name:{en:name.value+" (copy)"},clone_from:selected.value!.entity_id}});await load();await edit(data.entity_id);});}
async function openGlobal(){globalOpen.value=!globalOpen.value;if(globalOpen.value)await action(async()=>{const {data}=await rest.request<Record<string,unknown>>({url:"/api/cfg/webview"});globalInvalid.value=Boolean(data.allow_invalid_certificates);scheme.value=String(data.color_scheme||"dark");websiteData.value=String(data.website_data||"keep");globalButtons.value=JSON.stringify(data.buttons||{},null,2);});}
async function saveGlobal(){await action(async()=>{await rest.request({url:"/api/cfg/webview",method:"PATCH",data:{allow_invalid_certificates:globalInvalid.value,color_scheme:scheme.value,website_data:websiteData.value,buttons:JSON.parse(globalButtons.value)}});});}
async function preset(target:"entity"|"global", id:string){await action(async()=>{const {data}=await rest.request<{id:string;buttons:Record<string,unknown>}[]>({url:"/api/cfg/webview/button_presets"});const p=data.find(x=>x.id===id);if(!p)throw new Error("Preset not found");const current=target==="entity"?buttons:globalButtons;current.value=JSON.stringify({...JSON.parse(current.value),...p.buttons},null,2);});}
</script>
<template>
  <section class="webview-manager">
    <button class="button button--secondary" type="button" :aria-expanded="open" @click="toggle"><i class="fa-light fa-globe"></i> Web Views</button>
    <ScrollableEditorModal name="webview-manager" :show="open" :busy="busy" :title="globalOpen ? 'Global Web View settings' : 'Web Views'" @close="close">
      <div class="webview-manager__panel">
      <div class="webview-manager__toolbar">
        <button v-if="globalOpen" type="button" class="button button--secondary" @click="openGlobal">Back to Web Views</button>
        <template v-else>
          <button type="button" class="button button--secondary" @click="reset">New Web View</button>
          <button type="button" class="button button--secondary" @click="openGlobal">Global settings</button>
        </template>
      </div>
      <form v-if="globalOpen" id="webview-global-form" class="webview-manager__form" @submit.prevent="saveGlobal">
        <h4>Global Web View settings</h4>
        <label><input type="checkbox" v-model="globalInvalid"> Allow invalid certificates (unsafe)</label>
        <label>Color scheme<select v-model="scheme"><option>dark</option><option>light</option></select></label>
        <label>Website data<select v-model="websiteData"><option value="keep">Keep</option><option value="clear_cache_on_close">Clear cache on close</option><option value="clear_all_on_close">Clear all on close</option></select></label>
        <label>Button actions (JSON)<textarea v-model="globalButtons" rows="4"/></label>
        <div class="webview-manager__toolbar"><button type="button" class="button button--secondary" @click="preset('global','web_view_functions')">Navigation preset</button><button type="button" class="button button--secondary" @click="preset('global','page_keys')">Page keys</button></div>
      </form>
      <template v-else>
      <div class="webview-manager__list" aria-label="Existing Web Views"><button v-for="item in items" :key="item.entity_id" class="button button--secondary" :aria-pressed="selected?.entity_id===item.entity_id" @click="edit(item.entity_id)">{{item.name?.en||item.entity_id}} · {{item.options.editable===false?'Integration':'User'}}</button></div>
      <form id="webview-entity-form" class="webview-manager__form" @submit.prevent="save">
        <h4>{{selected?'Edit Web View':'Create Web View'}}</h4>
        <label>Name<input v-model="name" required></label>
        <template v-if="selected?.options.editable!==false">
          <label>URL<input v-model="url" type="url" required placeholder="https://dashboard.example.com"></label>
          <label>Authentication<select v-model="authType"><option>none</option><option>basic</option><option>bearer</option><option>header</option></select></label>
          <label v-if="authType==='basic'">Username<input v-model="username" required></label>
          <label v-if="authType==='header'">Header name<input v-model="headerName" required></label>
          <label v-if="authType!=='none'">Secret (blank retains existing)<input type="password" v-model="secret" autocomplete="new-password"></label>
          <label>Certificate SHA-256 fingerprint<input v-model="fingerprint" placeholder="Optional"></label>
          <label><input type="checkbox" v-model="allowInvalid"> Allow invalid certificate for this host</label>
          <label>Cookies (JSON; omit value to retain stored secret)<textarea v-model="cookies" rows="4"/></label>
          <label>User agent<input v-model="agent"></label>
          <label>Background color<input v-model="color" type="color"></label>
          <label><input type="checkbox" v-model="deviceApi"> Enable device state API</label>
        </template>
        <label>Zoom (%)<input type="number" min="25" max="400" v-model.number="zoom" required></label>
        <label>Reload interval (seconds; 0 = off)<input type="number" min="0" max="86400" v-model.number="reload" required></label>
        <label><input type="checkbox" v-model="navigation"> Show navigation</label>
        <label>Button actions (JSON)<textarea v-model="buttons" rows="4"/></label>
        <div class="webview-manager__toolbar"><button type="button" class="button button--secondary" @click="preset('entity','web_view_functions')">Navigation preset</button><button type="button" class="button button--secondary" @click="preset('entity','page_keys')">Page keys</button></div>
        <small>Authentication, TLS exceptions and device API are applied by the native UI, not an ordinary browser iframe.</small>
      </form>
      </template>
      </div>
      <template #footer>
        <p v-if="error" role="alert" class="webview-manager__error">{{error}}</p>
        <div class="webview-manager__footer">
          <button v-if="globalOpen" type="submit" form="webview-global-form" class="button button--primary" :disabled="busy">Save global settings</button>
          <template v-else>
            <button type="submit" form="webview-entity-form" class="button button--primary" :disabled="busy">Save</button>
            <button v-if="selected?.options.editable" type="button" class="button button--secondary" :disabled="busy" @click="clone">Clone</button>
            <button v-if="selected?.options.editable" type="button" class="button button--secondary" :disabled="busy" @click="remove">Delete</button>
          </template>
          <button type="button" class="button button--tertiary" :disabled="busy" @click="close">Close</button>
        </div>
      </template>
    </ScrollableEditorModal>
  </section>
</template>
<style scoped>
.webview-manager { position: relative; flex: 0 0 auto; min-width: 0; margin: .5rem 0 1rem; }
.webview-manager__panel { width: 100%; min-width: 0; }
.webview-manager__toolbar, .webview-manager__list, .webview-manager__footer { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; min-width: 0; }
.webview-manager__toolbar, .webview-manager__list { margin: .5rem 0; }
.webview-manager__list { max-height: 12rem; overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; align-content: flex-start; }
.webview-manager__list:empty { display: none; }
.webview-manager__list button { height: auto; min-height: 2.25rem; max-width: 100%; white-space: normal; overflow-wrap: anywhere; text-align: left; }
.webview-manager__list button[aria-pressed="true"] { border-color: var(--uc-theme-accent); }
.webview-manager__form { display: grid; grid-template-columns: minmax(0, 1fr); gap: .75rem; width: 100%; min-width: 0; padding: 1rem 0; }
.webview-manager__form label { display: grid; grid-template-columns: minmax(0, 1fr); gap: .3rem; min-width: 0; overflow-wrap: anywhere; }
.webview-manager__form label:has(input[type=checkbox]) { display: flex; align-items: center; }
.webview-manager__form input[type=checkbox] { flex: 0 0 auto; }
.webview-manager__form input:not([type=checkbox]), .webview-manager__form textarea, .webview-manager__form select { box-sizing: border-box; width: 100%; min-width: 0; max-width: 100%; padding: .55rem; border: 1px solid var(--uc-theme-color-40, #7778); border-radius: .5rem; background: transparent; color: inherit; font: inherit; }
.webview-manager__form textarea { resize: vertical; min-height: 5rem; white-space: pre-wrap; overflow-wrap: anywhere; }
.webview-manager__form input[type=color] { height: 2.75rem; }
.webview-manager__form option { color: #222; background: #fff; }
.webview-manager__footer { width: 100%; justify-content: flex-end; }
.webview-manager__footer button, .webview-manager__toolbar button { max-width: 100%; height: auto; min-height: 2.25rem; white-space: normal; overflow-wrap: anywhere; }
.webview-manager__error { color: #e77b7b; width: 100%; max-height: 5rem; overflow: auto; overflow-wrap: anywhere; }
@media (min-width: 640px) {
  .webview-manager__form { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .webview-manager__form h4, .webview-manager__form small, .webview-manager__form .webview-manager__toolbar, .webview-manager__form label:has(textarea), .webview-manager__form label:has(input[type=url]) { grid-column: 1 / -1; }
}
</style>
