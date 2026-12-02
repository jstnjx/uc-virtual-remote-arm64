<script setup lang="ts">
import { ref, watch, computed } from "vue";
import ApiConnection from "@/api";
import ScrollableEditorModal from "@/components/ui/ScrollableEditorModal.vue";
type Background={image:string;scale:"fill"|"fit"|"none";align:"top"|"center"|"bottom";dim:number};
type Widget={type:string;location:{x:number;y:number};size:{width:number;height:number};webview?:{webview_id:string;interactive?:boolean;zoom?:number};[key:string]:unknown};
type Page={page_id:string;name?:string;grid:{width:number;height:number};items:Widget[];background?:Background};
type UI={pages:Page[];background?:Background};
const props=defineProps<{entityId:string;entityType:"activity"|"remote"}>();
const emit=defineEmits<{(e:"updated"):void}>();
const rest=ApiConnection.rest(), opened=ref(false), busy=ref(false), error=ref(""), ui=ref<UI>({pages:[]}), resources=ref<{id:string}[]>([]), webviews=ref<{entity_id:string;name:Record<string,string>}[]>([]), scope=ref(""), image=ref(""), scale=ref<Background["scale"]>("fill"), align=ref<Background["align"]>("center"), dim=ref(40), widgetId=ref(""), interactive=ref(true), widgetZoom=ref<number|string>(""), x=ref(0),y=ref(0),w=ref(3),h=ref(3);
const route=computed(()=>"/api/"+(props.entityType==="activity"?"activities":"remotes")+"/"+encodeURIComponent(props.entityId)+"/ui");
const page=computed(()=>ui.value.pages.find(p=>p.page_id===scope.value));
const existing=computed(()=>ui.value.pages.flatMap(p=>(p.items||[]).filter(i=>i.type==="webview").map(i=>({page:p,item:i})))[0]);
function selectScope(){const value=scope.value?page.value?.background:ui.value.background;image.value=value?.image||"";scale.value=value?.scale||"fill";align.value=value?.align||"center";dim.value=value?.dim??40;if(page.value&&existing.value?.page.page_id===page.value.page_id){const item=existing.value.item;widgetId.value=item.webview?.webview_id||"";interactive.value=item.webview?.interactive!==false;widgetZoom.value=item.webview?.zoom??"";x.value=item.location.x;y.value=item.location.y;w.value=item.size.width;h.value=item.size.height;}}
watch(scope,selectScope);
async function run(f:()=>Promise<void>){busy.value=true;error.value="";try{await f();}catch(e){const ex=e as {response?:{data?:{message?:string}};message?:string};error.value=ex.response?.data?.message||ex.message||"Request failed";}finally{busy.value=false;}}
async function load(){const [a,b,c]=await Promise.all([rest.request<UI>({url:route.value}),rest.request<{id:string}[]>({url:"/api/resources/BackgroundImage",params:{limit:100}}),rest.request<{entity_id:string;name:Record<string,string>}[]>({url:"/api/webviews",params:{limit:100}})]);ui.value={...a.data,pages:a.data.pages||[]};resources.value=b.data;webviews.value=c.data;selectScope();}
async function toggle(){if(opened.value)return;opened.value=true;await run(load);}
function close(){opened.value=false;error.value="";}
watch(()=>props.entityId,()=>{scope.value="";if(opened.value)void run(load);});
async function saveBackground(clear=false){await run(async()=>{await rest.request({url:route.value+(scope.value?"/pages/"+encodeURIComponent(scope.value):""),method:"PATCH",data:{background:clear?null:{image:image.value,scale:scale.value,align:align.value,dim:dim.value}}});await load();emit("updated");});}
async function upload(event:Event){const input=event.target as HTMLInputElement;const file=input.files?.[0];if(!file)return;await run(async()=>{const form=new FormData();form.append("file",file);await rest.request({url:"/api/resources/BackgroundImage",method:"POST",data:form});await load();const resource=resources.value.find(r=>r.id===file.name);if(resource)image.value="custom:"+resource.id;});input.value="";}
async function saveWidget(remove=false){await run(async()=>{if(!page.value)throw new Error("Select an activity page");if(existing.value&&existing.value.page.page_id!==page.value.page_id)throw new Error("Remove the existing Web View widget from its page first.");const items=(page.value.items||[]).filter(i=>i.type!=="webview");
if(!remove){if(!widgetId.value)throw new Error("Select a Web View entity");if(x.value<0||y.value<0||w.value<3||h.value<3||x.value+w.value>page.value.grid.width||y.value+h.value>page.value.grid.height)throw new Error("Widget must fit inside the grid and be at least 3 × 3");if(items.some(i=>x.value<i.location.x+i.size.width&&x.value+w.value>i.location.x&&y.value<i.location.y+i.size.height&&y.value+h.value>i.location.y))throw new Error("Widget overlaps another item");items.push({type:"webview",webview:{webview_id:widgetId.value,interactive:interactive.value,...(widgetZoom.value!==""?{zoom:Number(widgetZoom.value)}:{})},location:{x:x.value,y:y.value},size:{width:w.value,height:h.value}});}
await rest.request({url:route.value+"/pages/"+encodeURIComponent(page.value.page_id),method:"PATCH",data:{items}});await load();emit("updated");});}
</script>
<template>
  <section class="current-ui-editor">
    <button type="button" class="button button--secondary" :aria-expanded="opened" @click="toggle">Backgrounds{{entityType==='activity'?' & Web View':''}}</button>
    <ScrollableEditorModal :name="'current-ui-editor-'+entityType" :title="entityType==='activity'?'Backgrounds & Web View':'Backgrounds'" :show="opened" :busy="busy" @close="close">
    <div class="current-ui-editor__panel">
      <p v-if="error" role="alert" class="current-ui-editor__error">{{error}}</p>
      <label>Page<select v-model="scope"><option value="">All pages (default)</option><option v-for="p in ui.pages" :key="p.page_id" :value="p.page_id">{{p.name||p.page_id}}</option></select></label>
      <label>Image<select v-model="image"><option value="">None / inherit</option><option v-for="r in resources" :key="r.id" :value="'custom:'+r.id">{{r.id}}</option></select></label>
      <label>Upload background (480 × 800 / 854)<input type="file" accept="image/png,image/jpeg,image/webp" @change="upload"></label>
      <label>Scale<select v-model="scale"><option>fill</option><option>fit</option><option>none</option></select></label>
      <label>Alignment<select v-model="align"><option>top</option><option>center</option><option>bottom</option></select></label>
      <label>Dim {{dim}}%<input type="range" min="0" max="80" v-model.number="dim"></label>
      <div class="current-ui-editor__actions"><button type="button" class="button button--primary" :disabled="busy||!image" @click="saveBackground()">Save background</button><button type="button" class="button button--secondary" :disabled="busy" @click="saveBackground(true)">Remove</button></div>
      <template v-if="entityType==='activity'&&page">
        <h4>Web View widget</h4><small v-if="existing&&existing.page.page_id!==scope">A Web View already exists on {{existing.page.name||existing.page.page_id}}.</small>
        <label>Web View<select v-model="widgetId"><option value="">Select</option><option v-for="v in webviews" :key="v.entity_id" :value="v.entity_id">{{v.name?.en||v.entity_id}}</option></select></label>
        <label><input type="checkbox" v-model="interactive"> Interactive (otherwise tap to open fullscreen)</label><label>Widget zoom (optional)<input type="number" min="25" max="400" v-model.number="widgetZoom"></label>
        <div class="current-ui-editor__grid"><label>X<input type="number" min="0" v-model.number="x"></label><label>Y<input type="number" min="0" v-model.number="y"></label><label>Width<input type="number" min="3" v-model.number="w"></label><label>Height<input type="number" min="3" v-model.number="h"></label></div>
        <div class="current-ui-editor__actions"><button type="button" class="button button--primary" :disabled="busy||!widgetId" @click="saveWidget()">Save widget</button><button v-if="existing?.page.page_id===scope" type="button" class="button button--secondary" :disabled="busy" @click="saveWidget(true)">Remove widget</button></div>
      </template>
    </div>
    </ScrollableEditorModal>
  </section>
</template>
<style scoped>
.current-ui-editor { position: relative; flex: 0 0 auto; min-width: 0; margin: .75rem 0; }
.current-ui-editor > button { height: auto; min-height: 2.25rem; max-width: 100%; white-space: normal; }
.current-ui-editor__panel { display: grid; grid-template-columns: minmax(0, 1fr); gap: .75rem; width: 100%; min-width: 0; }
.current-ui-editor__panel label { display: grid; grid-template-columns: minmax(0, 1fr); gap: .3rem; min-width: 0; overflow-wrap: anywhere; }
.current-ui-editor__panel label:has(input[type=checkbox]) { display: flex; align-items: center; }
.current-ui-editor__panel select, .current-ui-editor__panel input:not([type=checkbox]) { box-sizing: border-box; min-width: 0; width: 100%; max-width: 100%; color: inherit; background: transparent; font: inherit; }
.current-ui-editor__panel select, .current-ui-editor__panel input[type=number] { border: 1px solid var(--uc-theme-color-40, #7778); border-radius: .5rem; padding: .55rem; }
.current-ui-editor__panel option { background: #fff; color: #222; }
.current-ui-editor__grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .5rem; min-width: 0; }
.current-ui-editor__actions { display: flex; gap: .5rem; flex-wrap: wrap; min-width: 0; }
.current-ui-editor__actions button { max-width: 100%; height: auto; min-height: 2.25rem; white-space: normal; }
.current-ui-editor__error { color: #e77b7b; overflow-wrap: anywhere; }
@media (min-width: 640px) {
  .current-ui-editor__panel { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .current-ui-editor__panel h4, .current-ui-editor__panel small, .current-ui-editor__error, .current-ui-editor__grid, .current-ui-editor__actions { grid-column: 1 / -1; }
}
</style>
