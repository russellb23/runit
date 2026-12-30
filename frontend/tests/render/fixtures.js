// A small fake RelayOps server for the render test. Deterministic: the same request always gets the same answer.
// A small fake RelayOps server. Deterministic: same requests give same answers every run.
const fs=require('fs'); const path=require('path');
const ROOT=path.join(__dirname,'..','..','..');   // repository root
const CATALOG=JSON.parse(fs.readFileSync(path.join(ROOT,'src','permissions','catalog.json'),'utf8'));
const NOW='2026-01-15T10:00:00.000Z', EARLIER='2026-01-15T09:30:00.000Z', DAY='2026-01-14T10:00:00.000Z';
const uid=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const inc=(n,over={})=>({id:uid(n),incident_number:`RLY-${String(n).padStart(8,'0')}`,title:`Checkout latency high ${n}`,description:'p95 above 2s',severity:['critical','error','warning'][n%3],status:['triggered','acknowledged','resolved'][n%3],source:'prometheus',service:n%2?'checkout':'payments',labels:{team:'core',env:'prod'},assignee:n%2?'priya':null,escalation_policy_id:uid(900),created_at:EARLIER,updated_at:NOW,acknowledged_at:null,resolved_at:null,dedup_key:`k${n}`,...over});
const incidents=[inc(1),inc(2),inc(3),inc(4,{source:'storm',title:'Storm: 12 relays from checkout within 10 minutes',service:'checkout',severity:'critical',status:'triggered'}),inc(5,{escalation_policy_id:null})];
  const policy={id:uid(900),name:'Primary on-call',description:'Page the core team',timezone:'UTC',repeat_count:2,repeat_every_minutes:15,steps:[{delay_minutes:0,target_type:'user',target:'priya'},{delay_minutes:10,target_type:'schedule',target:uid(800)}]};
  const policy2={id:uid(901),name:'Leadership',description:'Escalate to leads',timezone:'UTC',repeat_count:1,repeat_every_minutes:30,steps:[{delay_minutes:0,target_type:'team',target:'core'}]};
const user=(n,h,ch)=>({id:uid(100+n),handle:h,display_name:h[0].toUpperCase()+h.slice(1),team:'core',groups:['core'],channels:ch,active:true});
const users=[{handle:'priya',team:'core',groups:['core','db'],active:true,channels:[{id:uid(201),channel:'email',destination:'priya@example.com',active:true},{id:uid(202),channel:'slack',destination:'https://hooks.slack.test/x',active:true}]},{handle:'arun',team:'core',groups:['core'],active:true,channels:[{id:uid(203),channel:'phone',destination:'+91 98765 43210',active:true}]}];
  const schedule={id:uid(800),name:'Core rotation',timezone:'UTC',rotation_interval_minutes:1440,rotation_starts_at:DAY,members:['priya','arun'],team:'core',created_at:DAY,updated_at:NOW};
const accounts=[{id:uid(301),email:'owner@relayops.local',display_name:'Owner',role:'owner',active:true,is_product_owner:false,created_at:DAY,must_change_password:false,temp_password_expires_at:null,last_login_at:NOW,password_changed_at:DAY,created_by:''},{id:uid(302),email:'new.person@example.com',display_name:'New Person',role:'responder',active:true,is_product_owner:false,created_at:EARLIER,must_change_password:true,temp_password_expires_at:'2026-01-22T10:00:00.000Z',last_login_at:null,password_changed_at:null,created_by:'Owner'}];
const OWNER={id:uid(301),email:'owner@relayops.local',display_name:'Owner',role:'owner',is_product_owner:false};
const TENANT={id:uid(1),name:'Acme',slug:'acme'};
const caps=CATALOG.capabilities;
const matrix={roles:CATALOG.roles,capabilities:caps.map(c=>({id:c.id,group:c.group,label:c.label,description:c.description,sensitive:c.sensitive,editable_roles:c.editable_roles,requires:c.requires,api:c.api,ui:c.ui,defaults:Object.fromEntries(CATALOG.roles.map(r=>[r,c.default_roles.includes(r)])),effective:Object.fromEntries(CATALOG.roles.map(r=>[r,c.default_roles.includes(r)]))})),overrides:[]};
const routingRule={id:uid(501),name:'Unrouted checkout alerts',mode:'dry_run',position:0,conditions:[{field:'service',op:'equals',value:'checkout'}],route_id:uid(900),route_name:'Primary on-call',hourly_limit:60,tripped_at:null,activated_at:null,created_by:'Owner',stats:{applied_24h:0,would_apply_24h:4,failed_24h:0,applied_1h:0}};
const stormRule={id:uid(601),name:'Checkout storm',mode:'dry_run',conditions:[{field:'severity',op:'equals',value:'critical'}],group_by:'service',window_minutes:10,threshold:10,cooldown_minutes:60,route_id:uid(901),route_name:'Leadership',max_storms_per_hour:3,severity:'auto',tripped_at:null,stats:{storms_24h:0,would_open_24h:1,relays_24h:12}};
const decision={id:uid(701),incident_id:uid(1),incident_number:'RLY-00000001',incident_title:'Checkout latency high 1',rule_id:uid(501),rule_name:'Unrouted checkout alerts',kind:'rule',outcome:'would_apply',from_route:null,to_route:'Primary on-call',from_route_id:null,to_route_id:uid(900),reason:'dry run: nothing was changed',actor:'routing rule',created_at:NOW};
const CONNECTORS=(()=>{const c=JSON.parse(fs.readFileSync(path.join(ROOT,'src','connectors','catalog.json'),'utf8'));return Array.isArray(c)?c:(c.connectors||c.definitions||[])})();
const state={loggedIn:true,mustChange:false,role:'owner'};
const heldBy=role=>CATALOG.capabilities.filter(c=>role==='owner'||c.default_roles.includes(role)).map(c=>c.id);
function writeReply(method){ return [method==='POST'?201:200,{ok:true,policy:{...policy2,id:uid(902),name:'New route'},schedule:{...schedule,id:uid(802),name:'New rotation'},user:users[0],integration:{id:uid(971),connector_key:'alert_api',name:'New connection',enabled:true,configuration:{},credential_reference:null,validation_status:'valid',last_validated_at:NOW},rule:{...routingRule,id:uid(502)},account:accounts[1],incident:incidents[0],api_key:{id:uid(981),name:'New key',role:'integration',active:true,last_used_at:null,expires_at:null},key:'rk_demo_secret_value',secret:'rk_demo_secret_value',tenant:{id:uid(2),name:'New tenant',slug:'new-tenant',created_at:NOW,active:true},recipient:users[0],lead:{team:'core',handle:'priya'},result:{ok:true},valid:true,checks:[],status:'valid',message:'ok'}]; }
const SCRIPTED_WRITES=/^(PUT \/v1\/profile|POST \/v1\/incidents\/[^/]+\/(assign|spike)|POST \/v1\/auth\/(login|change-password|logout|accounts)|POST \/v1\/auth\/accounts\/[^/]+\/reset-passcode|POST \/v1\/alerts|POST \/v1\/demo\/relay|POST \/v1\/schedules\/[^/]+\/plan(\/apply)?|POST \/v1\/(routing|storm)-rules\/replay)$/;
function respond(method,pathAndQuery,body){
  const [p,q]=pathAndQuery.split('?'); const get=method==='GET';
  if(!get&&!SCRIPTED_WRITES.test(method+' '+p)) return writeReply(method);
  if(method==='PUT'&&p==='/v1/profile') return [200,{profile:{id:uid(301),email:'owner@relayops.local',display_name:(body&&body.display_name)||'Owner',role:state.role,phone:(body&&body.phone)||'',job_title:(body&&body.job_title)||'',timezone:(body&&body.timezone)||'UTC',created_at:DAY,last_login_at:NOW,password_changed_at:DAY}}];
  if(method==='POST'&&/^\/v1\/incidents\/[^/]+\/assign$/.test(p)) return [200,{mode:(body&&body.assignee==='arun')?'requested':'assigned',assignee:(body&&body.assignee)||'priya'}];
  if(method==='POST'&&/^\/v1\/incidents\/[^/]+\/spike$/.test(p)) return [201,{team_lead:'priya',id:uid(660)}];
  if(method==='POST'&&/^\/v1\/schedules\/[^/]+\/plan$/.test(p)) return [200,{schedule_id:uid(800),schedule_name:'Core rotation',method:'balanced',starts_at:'2026-02-01T09:00:00.000Z',ends_at:'2026-02-08T09:00:00.000Z',shift_hours:24,min_rest_hours:24,replaces:1,slots:[0,1,2].map(i=>({index:i,starts_at:`2026-02-0${i+1}T09:00:00.000Z`,ends_at:`2026-02-0${i+2}T09:00:00.000Z`,handle:i%2?'arun':'priya',unavailable:i===1?['arun']:[],warnings:i===1?['marked away']:[]})),members:[{handle:'priya',shifts:2,planned_hours:48,initial_hours:24,final_hours:72},{handle:'arun',shifts:1,planned_hours:24,initial_hours:0,final_hours:24}],warnings:['arun is away for part of this period']}];
  if(method==='POST'&&/^\/v1\/schedules\/[^/]+\/plan\/apply$/.test(p)) return [200,{applied:3,replaced:1,conflicts:0}];
  if(method==='POST'&&p==='/v1/routing-rules/replay') return [200,{days:7,relays_in_window:40,unrouted_scanned:12,matched:5,peak_per_hour:3,suggested_hourly_limit:10,by_severity:{critical:2,error:3},top_assignees:[{handle:'priya',relays:3},{handle:'unassigned',relays:2}],samples:incidents.slice(0,3).map(i=>({id:i.id,incident_number:i.incident_number,title:i.title,severity:i.severity,service:i.service,assignee:i.assignee,created_at:i.created_at})),note:'Only relays that currently have no route are scanned.'}];
  if(method==='POST'&&p==='/v1/storm-rules/replay') return [200,{days:7,relays_scanned:40,matched:14,storms:2,list:[{group:'checkout',opened_at:EARLIER,relays_at_open:10,absorbed_after:4,total_relays:14,last_relay_at:NOW},{group:'payments',opened_at:NOW,relays_at_open:10,absorbed_after:0,total_relays:10,last_relay_at:NOW}],note:'Based on arrival times only.'}];
  if(method==='POST'&&p==='/v1/demo/relay') return [201,{incident_number:'RLY-00000099',id:uid(99),incident:incidents[0]}];
  if(method==='POST'&&(p==='/v1/auth/accounts'||/^\/v1\/auth\/accounts\/[^/]+\/reset-passcode$/.test(p))) return [p==='/v1/auth/accounts'?201:200,{account:{...accounts[1],email:(body&&body.email)||accounts[1].email,display_name:(body&&body.display_name)||accounts[1].display_name},temporary_passcode:'K7M2-QX9R-4TVB',expires_at:'2026-01-22T10:00:00.000Z',sign_in:{organization:'acme',email:(body&&body.email)||accounts[1].email},emailed:false,email_error:null}];
  if(method==='POST'&&p==='/v1/alerts') return [201,{incident:incidents[0]}];
  if(p==='/v1/auth/me'){ if(!state.loggedIn) return [401,{error:'sign in'}]; return [200,{user:{...OWNER,role:state.role},tenant:TENANT,session_id:uid(9),must_change_password:state.mustChange}]; }
  if(p==='/v1/auth/login'&&method==='POST'){ state.loggedIn=true; return [200,{user:{...OWNER,must_change_password:state.mustChange},tenant:TENANT,session_id:uid(9),expires_in:43200}]; }
  if(p==='/v1/auth/change-password'&&method==='POST'){ state.mustChange=false; return [200,{ok:true,must_change_password:false}]; }
  if(p==='/v1/auth/logout') return [204,null];
  if(p==='/v1/permissions/me') return [200,{role:state.role,capabilities:heldBy(state.role)}];
  if(p==='/v1/permissions') return [200,matrix];
  if(p==='/v1/incidents'&&get) return [200,{incidents,total:incidents.length}];
  let m; if((m=p.match(/^\/v1\/incidents\/([^/]+)$/))&&get){const f=incidents.find(i=>i.id===m[1])||incidents[0];return [200,{incident:f,...f}]}
  if(/^\/v1\/incidents\/[^/]+\/events$/.test(p)) return [200,{events:[{id:1,kind:'triggered',actor:'prometheus',note:'Alert fired',created_at:EARLIER},{id:2,kind:'routed',actor:'routing rule',note:'Routed to "Primary on-call"',created_at:NOW}]}];
  if(/^\/v1\/incidents\/[^/]+\/routing$/.test(p)) return [200,{route_id:uid(900),route_name:'Primary on-call',status:'triggered',can_revert:true,decisions:[decision]}];
  if(/^\/v1\/incidents\/[^/]+\/storm$/.test(p)){ const id=p.split('/')[3]; if(id===uid(4)) return [200,{role:'parent',storm:{id:uid(650),rule_name:'Checkout storm',group_key:'checkout',mode:'active',status:'open',member_count:2,opened_at:EARLIER,last_member_at:NOW,incident_id:uid(4),parent_number:'RLY-00000004',parent_title:'Storm'},members:[{id:uid(1),incident_number:'RLY-00000001',title:'Checkout latency high 1',severity:'error',status:'triggered',created_at:EARLIER},{id:uid(2),incident_number:'RLY-00000002',title:'Checkout latency high 2',severity:'warning',status:'resolved',created_at:EARLIER}]}]; return [200,{role:null,storm:null,members:[]}]; }
  if(p==='/v1/tenant') return [200,{role:state.role,is_product_owner:false,tenant:TENANT}];
  if(p==='/v1/escalation-policies') return [200,{policies:[policy,policy2]}];
  if(p==='/v1/schedules') return [200,{schedules:[schedule]}];
  if(/^\/v1\/schedules\/[^/]+\/on-call$/.test(p)) return [200,{handle:'priya',source:'rotation',ends_at:'2026-01-16T10:00:00.000Z'}];
  if(/^\/v1\/schedules\/[^/]+\/shifts$/.test(p)) return [200,{shifts:[{id:uid(810),handle:'priya',starts_at:NOW,ends_at:'2026-01-16T10:00:00.000Z',source:'plan',created_by:'Owner'}]}];
  if(p==='/v1/unavailability') return [200,{unavailability:[{id:uid(820),handle:'arun',starts_at:'2026-01-20T08:00:00.000Z',ends_at:'2026-01-22T08:00:00.000Z',reason:'Holiday',created_by:'Owner'}]}];
  if(p==='/v1/notification-users'||p==='/v1/notification-recipients') return [200,{users,recipients:[]}];
  if(p==='/v1/responders') return [200,{responders:[{handle:'priya',team:'core',groups:['core'],channels:['email','slack']},{handle:'arun',team:'core',groups:['core'],channels:['phone']}],leads:[{team:'core',handle:'priya'}]}];
  if(p==='/v1/me/responder') return [200,{handle:'priya',label:'priya',led_teams:['core']}];
  if(p==='/v1/team-leads') return [200,{leads:[{team:'core',handle:'priya'}]}];
  if(p==='/v1/assignment-requests') return [200,{requests:[]}];
  if(p==='/v1/spikes') return [200,{spikes:[]}];
  if(p==='/v1/auth/accounts') return [200,{accounts}];
  if(p==='/v1/auth/sessions') return [200,{sessions:[{id:uid(9),created_at:EARLIER,last_seen_at:NOW,expires_at:'2026-01-16T10:00:00.000Z',user_agent:'jsdom',current:true}]}];
  if(p==='/v1/profile') return [200,{profile:{id:uid(301),email:'owner@relayops.local',display_name:'Owner',role:'owner',phone:'+91 98765 43210',job_title:'Engineering lead',timezone:'Asia/Kolkata',created_at:DAY,last_login_at:NOW,password_changed_at:DAY},responder:{handle:'priya',team:'core',groups:['core'],channels:[{channel:'email',active:true},{channel:'slack',active:true}]}}];
  if(p==='/v1/analytics/incidents') return [200,{total:7,by_integration:[['prometheus',6],['storm',1]],by_user:[['priya',4],['unassigned',3]]}];
  if(p==='/v1/analytics/performance') return [200,{days:7,overall:{name:'All',handled:12,acknowledged:10,resolved:9,mtat_seconds:180,mttr_seconds:2400},by_user:[{name:'priya',handled:7,acknowledged:7,resolved:6,mtat_seconds:120,mttr_seconds:1800},{name:'arun',handled:5,acknowledged:3,resolved:3,mtat_seconds:null,mttr_seconds:null}],by_team:[{name:'core',handled:12,acknowledged:10,resolved:9,mtat_seconds:180,mttr_seconds:2400}]}];
  if(/^\/v1\/intelligence\/duplicates/.test(p)) return [200,{hours:24,sensitivity:'balanced',threshold:0.85,window_minutes:60,scanned:5,clusters:[{primary:incidents[0],duplicates:[{relay:incidents[1],similarity:0.93}]}]}];
  if(/^\/v1\/intelligence\/groups/.test(p)) return [200,{mode:'nlp',hours:24,sensitivity:'balanced',status:'ok',scanned:5,ungrouped:1,groups:[{label:'Checkout latency',kind:'nlp',top_terms:['checkout','latency'],size:2,relays:[incidents[0],incidents[1]]},{label:'Checkout',kind:'rules',rule_id:uid(450),rule_name:'By service',size:1,relays:[incidents[2]]}]}];
  if(/^\/v1\/intelligence\/anomalies/.test(p)) return [200,{hours:24,anomalies:[{kind:'volume',dimension:'service',severity:'high',title:'Volume spike from checkout',detail:'9 relays in the last hour',subject:'checkout',score:4.2},{kind:'unfamiliar',severity:'medium',title:'An unfamiliar relay',detail:'Unlike anything in the last 7 days',subject:'RLY-00000005',score:0.12,relay:{id:uid(5),incident_number:'RLY-00000005',title:'Disk almost full',assignee:null}}],notes:['Scanned 40 relays']}];
  if(/^\/v1\/intelligence\/merged/.test(p)) return [200,{merged:[{id:uid(2),incident_number:'RLY-00000002',title:'Checkout latency high 2',severity:'warning',merged_into:uid(1),primary_number:'RLY-00000001',primary_title:'Checkout latency high 1',updated_at:NOW}]}];
  if(p==='/v1/relay-group-rules') return [200,{rules:[{id:uid(450),name:'By service',enabled:true,position:0,conditions:[{field:'service',op:'equals',value:'checkout'}],group_label:'Checkout'}]}];
  if(p==='/v1/routing-rules') return [200,{rules:[routingRule]}];
  if(p==='/v1/routing-decisions') return [200,{days:7,decisions:[decision]}];
  if(p==='/v1/system-notices') return [200,{notices:[{id:uid(750),kind:'routing_first_fire',subject:'[RelayOps] Routing rule "Unrouted checkout alerts" routed its first relay',body:'It routed RLY-00000001.',status:'sent',last_error:'',created_at:NOW,sent_at:NOW}]}];
  if(p==='/v1/storm-rules') return [200,{rules:[stormRule]}];
  if(p==='/v1/storms') return [200,{days:7,storms:[{id:uid(650),rule_name:'Checkout storm',group_key:'checkout',mode:'active',status:'open',member_count:12,opened_at:EARLIER,last_member_at:NOW,incident_id:uid(4),parent_number:'RLY-00000004',parent_title:'Storm: 12 relays'}]}];
  if(p==='/v1/notification-deliveries') return [200,{deliveries:[{id:uid(950),channel:'email',status:'sent',attempts:1,next_attempt_at:NOW,last_error:''},{id:uid(951),channel:'slack',status:'failed',attempts:3,next_attempt_at:NOW,last_error:'webhook returned 500'}]}];
  if(p==='/v1/integrations') return [200,{integrations:[{id:uid(970),connector_key:'alert_api',name:'Alert API',enabled:true,configuration:{},credential_reference:null,validation_status:'valid',last_validated_at:NOW}]}];
  if(p==='/v1/integration-catalog') return [200,{connectors:CONNECTORS}];
  if(p==='/v1/tenants') return [200,{tenants:[{id:uid(1),name:'Acme',slug:'acme',created_at:DAY,active:true,api_key_count:2,user_count:3}]}];
  if(p==='/v1/api-keys') return [200,{api_keys:[{id:uid(980),name:'Monitoring',role:'integration',active:true,last_used_at:NOW,expires_at:null}]}];
  return get?[200,{}]:writeReply(method);
}
module.exports={respond,state,CATALOG,NOW};
