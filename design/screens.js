// Feed to openpencil eval design/source.html --stdin -o design/Canvas-Tools.fig
const page = figma.currentPage;
for (const n of page.children) n.remove();
page.name = '01   Client editing';
const library = figma.createPage();
library.name = '02   Components';
const ink = '#1e1e1e', gray = '#585f67', light = '#dddddf', blue = '#3858e9', white = '#ffffff';
const pine = '#143e37', moss = '#406657', sand = '#f6f3e9', sea = '#197e83', mint = '#90cec0', red = '#d75632';
const paint = (hex, opacity=1) => [{
  type:'SOLID', opacity, color:{r:parseInt(hex.slice(1,3),16)/255, g:parseInt(hex.slice(3,5),16)/255,b:parseInt(hex.slice(5,7),16)/255}
}];
function add(parent, node, name, x, y, color, w, h, radius) {
  parent.appendChild(node);
  node.name=name; node.x=x; node.y=y;
  if (w && h) node.resize(w,h);
  node.strokes=[]; node.fills = color ? paint(color) : [];
  if (radius) node.cornerRadius=radius;
  return node;
}
const rect=(p,n,x,y,w,h,c,r=0)=>add(p,figma.createRectangle(),n,x,y,c,w,h,r);
const frame=(p,n,x,y,w,h,c,r=0)=>add(p,figma.createFrame(),n,x,y,c,w,h,r);
const dot=(p,n,x,y,d,c)=>add(p,figma.createEllipse(),n,x,y,c,d,d);
const comp=(n,x,y,w,h,c)=>add(library,figma.createComponent(),n,x,y,c,w,h);
function use(p,master,x=0,y=0) {
  const instance=master.createInstance();p.appendChild(instance);instance.x=x;instance.y=y;
  return instance;
}
function stroke(node,color,weight=1) {
  node.strokes=paint(color);node.strokeWeight=weight;node.strokeAlign='INSIDE';return node;
}
function text(p,s,x,y,size=14,color=ink,weight='Regular',name=s) {
  const t=add(p,figma.createText(),name,x,y,color);
  t.fontName={family:'Inter',style:weight};t.fontSize=size;
  t.characters=s;t.textAutoResize='WIDTH_AND_HEIGHT';
  return t;
}
function path(p,name,x,y,data,fill,line,width=1.6) {
  const v=figma.createVector();
  // OpenPencil's vector API accepts absolute lines and cubic curves.
  let a=0,b=0;
  data = data.match(/[MLHVQZ][^MLHVQZ]*/g).map(segment=>{
    const op=segment[0];
    if(op==='Z')return op;
    const [u,v,r,s]=segment.slice(1).trim().split(/\s+/).map(Number);
    if(op==='Q'){
      const curve=['C',(a+2*u)/3,(b+2*v)/3,(r+2*u)/3,(s+2*v)/3,r,s].join(' ');
      a=r;b=s;return curve;
    }
    if(op!=='V')a=u;
    if(op!=='H')b=op==='V'?u:v;
    return [op==='M'?'M':'L',a,b].join(' ');
  }).join(' ');
  v.vectorPaths=[{windingRule:'NONZERO',data}];
  add(p,v,name,x,y,fill);
  if(line){v.strokes=paint(line);v.strokeWeight=width;v.strokeCap='ROUND';v.strokeJoin='ROUND';}
  return v;
}
const symbols={
  add:'M0 8 L16 8 M8 0 L8 16',close:'M0 0 L12 12 M12 0 L0 12',
  undo:'M6 0 L0 6 L6 12 M0 6 L10 6 Q17 6 17 13 L17 15',
  redo:'M11 0 L17 6 L11 12 M17 6 L7 6 Q0 6 0 13 L0 15',
  list:'M0 0 L18 0 M4 6 L18 6 M8 12 L18 12',
  edit:'M0 12 L12 0 L16 4 L4 16 L0 16 Z M9 3 L13 7',
  panel:'M0 0 H19 V16 H0 Z M12 0 V16',
  desktop:'M0 0 H19 V13 H0 Z M9.5 13 V17 M4 17 H15',
  arrow:'M0 0 L6 6 L0 12',up:'M0 6 L6 0 L12 6',down:'M0 0 L6 6 L12 0',
  external:'M8 0 H16 V8 M16 0 L6 10 M4 2 H0 V16 H14 V12',
  copy:'M5 5 H16 V17 H5 Z M0 12 V0 H11',
  trash:'M0 3 H16 M5 3 V0 H11 V3 M2 3 L3 17 H13 L14 3 M6 7 V13 M10 7 V13',
  box:'M0 5 L9 0 L18 5 L9 10 Z M0 5 V15 L9 20 L18 15 V5 M9 10 V20',
  rows:'M0 0 H2 M6 0 H18 M0 6 H2 M6 6 H18 M0 12 H2 M6 12 H18',
  link:'M7 4 L10 1 Q13 -1 16 2 Q19 5 16 8 L13 11 M4 7 L1 10 Q-1 13 2 16 Q5 19 8 16 L11 13 M5 13 L13 5',
  compass:'M12 0 L16 9 L24 12 L15 16 L12 24 L9 15 L0 12 L9 9 Z',
};
function icon(p,k,x,y,c=ink) {return path(p,k,x,y,symbols[k],null,c,1.7);}
function btn(p,label,x,y,w,kind='solid') {
  const fill=kind==='solid', border=kind==='outline';
  const b=frame(p,label,x,y,w,36,fill?blue:white,4);
  if(border) stroke(b,blue);
  text(b,label,fill?16:12,10,13,fill?white:blue,'Medium');
  return b;
}
function dots(p,x,y){for(let i=0;i<3;i++)dot(p,'More',x,y+i*6,3,ink);}

const header=comp('WordPress / Editor toolbar',0,0,1280,64,white);
const home=frame(header,'WordPress',0,0,64,64,ink);
stroke(dot(home,'Mark',14,14,36,null),white,1.5);
text(home,'W',19,17,25,white,'Bold');
rect(header,'Add block',84,16,32,32,blue,3);icon(header,'add',92,24,white);
icon(header,'undo',140,24);icon(header,'redo',180,24,'#91969c');icon(header,'list',226,26);
rect(header,'Command palette',436,14,374,36,'#f1f1f1',4);
text(header,'West of Ireland',530,24,13,ink,'Medium');text(header,'·  Page',634,24,13,gray);
text(header,'⌘ K',770,24,12,gray);
icon(header,'external',1012,24);icon(header,'desktop',1053,24);
rect(header,'Content selected',1088,14,36,36,ink,4);icon(header,'edit',1098,24,white);
icon(header,'panel',1141,24);btn(header,'Save',1180,14,62);dots(header,1260,25);
rect(header,'Bottom border',64,63,1216,1,light);

const side=comp('WordPress / Etch content sidebar',1350,0,306,776,white);
rect(side,'Divider',0,0,1,776,light);
text(side,'Etch content',20,21,15,ink,'Semi Bold');icon(side,'close',269,24);
rect(side,'Divider',0,60,306,1,light);
text(side,'Click text on the canvas to edit it. Open a',20,82,13,gray);
text(side,'component or loop below to manage its',20,103,13,gray);
text(side,'fields and items.',20,124,13,gray);
const entries=[['Trip overview','Component','box'],['Places to stop','Local list','rows'],['Travel tips','Component','box'],['Related routes','Shared list','rows'],['Latest stories','Query parameters','rows']];
entries.forEach(([name,type,symbol],i)=>{
  const y=164+i*74;
  rect(side,'Divider',0,y,306,1,light);
  icon(side,symbol,21,y+(symbol==='box'?26:31),gray);
  text(side,name,55,y+17,14,ink,'Semi Bold');text(side,type,55,y+39,12,gray);
  icon(side,'arrow',274,y+30,gray);
});
rect(side,'Divider',0,534,306,1,light);

// The sample page artwork remains entirely editable, including the coast,
// wave lines, cliffs and lighthouse.
const coast=comp('Artwork / Blacksod lighthouse',0,132,410,344,'#bbdfd9');
coast.clipsContent=true;
dot(coast,'Evening sun',230,40,114,'#ffb36b');
path(coast,'Cloud',17,39,'M0 18 Q2 9 19 10 Q31 -10 53 10 Q69 8 75 18 Z','#fef6dc');
path(coast,'Cloud',129,75,'M0 11 Q2 5 11 6 Q23 -6 33 6 Q45 5 47 11 Z','#fef6dc');
path(coast,'Mountain range',0,108,'M0 40 L32 26 L58 28 L120 0 L154 10 L175 27 L200 30 L228 50 L275 57 L327 29 L371 26 L410 6 V105 H0 Z','#75afa5');
path(coast,'Hills',0,144,'M0 35 L65 0 L134 17 L210 51 L258 39 L295 25 L321 27 L355 4 L410 25 V94 H0 Z','#458e80');
rect(coast,'Atlantic',0,192,410,152,sea);
path(coast,'Sand bank',0,188,'M0 0 L86 0 L145 6 L202 6 L257 12 L0 12 Z','#cee1c2');
path(coast,'Headland',0,173,'M0 0 L101 10 L158 31 L127 33 L102 52 L0 88 Z','#226453');
for(const [x,y,w] of [[169,213,66],[266,223,88],[138,236,63],[232,247,44],[299,267,95],[218,271,21],[340,240,40],[197,223,19],[310,282,46],[286,212,15]])rect(coast,'Whitecap',x,y,w,2,'#bde6d7',1);
path(coast,'Basalt',0,205,'M0 10 L79 0 L158 32 L152 55 L185 90 L93 110 L0 115 Z','#133f3d');
path(coast,'Grass',0,184,'M0 6 L74 0 L130 22 L158 54 L99 41 L66 42 L0 60 Z','#82a54e');
path(coast,'Shore',0,269,'M0 28 L76 0 L118 14 L204 47 L239 75 H0 Z','#305f47');
path(coast,'Dunes',0,258,'M0 0 L66 19 L116 52 L193 65 L215 86 H0 Z','#b3c665');
path(coast,'Cliffs',159,236,'M0 108 L58 65 L131 56 L150 29 L186 14 L251 0 V108 Z','#123e39');
path(coast,'Grassy outcrop',221,224,'M0 80 L89 21 L189 0 V34 L116 43 L70 69 Z','#67934c');
path(coast,'Near shore',276,284,'M0 60 L49 25 L134 0 V60 Z','#54803f');
path(coast,'Lighthouse tower',61,110,'M10 0 H39 L48 86 H0 Z','#fff9df');
path(coast,'Lighthouse shade',89,110,'M0 0 H11 L20 86 H7 Z','#c3d4c6');
rect(coast,'Red band',68,136,35,16,red);
rect(coast,'Gallery',64,106,42,6,pine);
rect(coast,'Lantern',74,89,22,17,'#fff0ad');
stroke(rect(coast,'Lantern frame',74,89,22,17,null),pine,3);
path(coast,'Copper roof',68,75,'M0 14 L17 0 L34 14 Z',red);
rect(coast,'Finial',84,69,2,9,pine);
rect(coast,'Door',80,175,10,21,pine,2);
rect(coast,'Window',82,121,6,9,pine);
for(const [x,y] of [[184,49],[157,30],[208,67]])path(coast,'Gull',x,y,'M0 0 Q7 0 10 5 Q15 0 21 0',null,pine,1.8);
for(let i=0;i<3;i++){
  const c=comp(['Artwork / Harbour','Artwork / Hills','Artwork / Beach'][i],460+i*300,132,272,124,['#f5d5ad','#cfe2d1','#b9dee0'][i]);
  c.clipsContent=true;
  dot(c,'Sun',i===1?52:178,19,48,['#ec824e','#f7b564','#fff6cf'][i]);
  path(c,'Island',0,33,'M0 32 L54 19 L87 0 L153 27 L220 32 L272 13 V80 H0 Z',['#d49164','#88aa74','#6aaca1'][i]);
  rect(c,'Water',0,75,272,49,[sea,'#83ba9f','#60b6ae'][i]);
  if(i===0){
    for(const [x,y] of [[24,60],[55,52],[86,64]]){
      rect(c,'Cottage',x,y,28,21,'#fff9e8');
      path(c,'Roof',x-3,y-11,'M0 12 L17 0 L34 12 Z',red);rect(c,'Door',x+9,y+8,8,13,pine);
    }
    path(c,'Quay',0,74,'M0 0 L128 11 L144 22 L73 28 L0 50 Z',pine);
    path(c,'Sail',184,51,'M0 35 L21 0 L21 35 Z','#fff8dc');
    path(c,'Boat',179,88,'M0 0 H40 L32 7 H6 Z',pine);
  }else if(i===1){
    path(c,'Peak',0,23,'M0 67 L82 45 L164 0 L231 45 L272 54 V101 H0 Z','#3a775d');
    path(c,'Valley',0,60,'M0 0 Q95 8 192 64 H0 Z','#98ad4c');
    path(c,'Forest',93,63,'M0 61 L50 54 L135 16 L179 0 V61 Z',pine);
  }else{
    path(c,'Sand',0,82,'M0 0 L166 4 L110 15 Q97 23 272 33 V42 H0 Z','#ffe5ac');
    path(c,'Cape',0,42,'M0 0 L92 28 L118 42 L0 42 Z',moss);
    path(c,'High grass',0,96,'M0 0 L76 10 L136 28 H0 Z',pine);
  }
}
const cards=library.children.slice(-3);
const layout=comp('Page / Coastal route',0,550,974,776,white);
const overview=frame(layout,'Trip overview',55,79,864,344,sand,4);
overview.clipsContent=true;
use(overview,coast,454,0);
text(overview,'FIELD NOTES     /     IRELAND',32,31,12,moss,'Bold');
text(overview,'The coast road',31,77,43,pine,'Bold');
text(overview,'Follow the Atlantic from quiet fishing villages',33,155,16,pine);
text(overview,'to the windswept shores of Connemara.',33,181,16,pine);
const cta=frame(overview,'CTA',32,252,159,48,pine,24);
text(cta,'View itinerary',20,15,14,white,'Semi Bold');
path(cta,'Arrow',121,18,'M0 6 H16 M10 0 L16 6 L10 12',null,white,1.8);
text(layout,'Places to stop',55,464,27,pine,'Bold');
text(layout,'01  /  03',859,477,12,moss,'Semi Bold');
for(let i=0;i<3;i++){
  const card=frame(layout,'Stop '+(i+1),55+i*296,518,272,195,white);
  use(card,cards[i]);
  text(card,['Clifden Bay','Twelve Bens','Dog’s Bay'][i],0,139,18,pine,'Semi Bold');
  text(card,['Fishing village','Mountain trail','White sand beach'][i],0,167,13,moss);
  icon(card,'external',251,144,pine);
}
rect(layout,'Editor footer',0,746,974,1,light);
text(layout,'Page',22,754,12,gray);icon(layout,'arrow',68,755,gray);
text(layout,'Etch Component',88,754,12,gray);

function screen(n,x,y){
  const s=frame(page,n,x,y,1280,840,white);
  s.clipsContent=true;
  use(s,header);use(s,layout,0,64);use(s,side,974,64);
  return s;
}
function toolbar(s,x,y,rich){
  const t=frame(s,'Context toolbar',x,y,rich?314:200,44,white,4);
  stroke(t,ink);icon(t,'edit',14,14);
  text(t,'Edit content',42,14,13,ink,'Medium');
  rect(t,'Separator',137,1,1,42,light);
  if(rich){
    text(t,'B',155,10,19,ink,'Bold');text(t,'I',192,10,19,ink,'Medium');
    icon(t,'link',224,13);rect(t,'Separator',266,1,1,42,light);
  }
  dots(t,rich?288:166,14);
}
const first=screen('01   Edit a component title',0,0);
stroke(rect(first,'Text focus',80,215,388,64,null,2),blue,2);
rect(first,'Caret',404,225,2,43,blue);
toolbar(first,80,163,false);
const rich=screen('02   Format HTML on the canvas',1360,0);
stroke(rect(rich,'Paragraph focus',80,290,389,62,null,2),blue,2);
rect(rich,'Text selection',173,298,63,21,'#3858e9').opacity=0.17;
toolbar(rich,80,358,true);

function dialog(s,title,x,y,w,h){
  rect(s,'Modal backdrop',0,0,1280,840,'#101517').opacity=0.42;
  const m=frame(s,title,x,y,w,h,white,8);
  text(m,title,26,24,20,ink,'Semi Bold');icon(m,'close',w-42,31);
  rect(m,'Footer line',26,h-78,w-52,1,light);
  btn(m,'Cancel',w-234,h-56,72,'flat');btn(m,'Apply changes',w-154,h-56,128);
  return m;
}
function field(m,title,value,x,y,w,h=44,active=false){
  text(m,title,x,y,12,gray,'Semi Bold');
  stroke(rect(m,'Input',x,y+23,w,h,white,3),active?blue:'#898d92',active?2:1);
  text(m,value,x+13,y+36,14);
}
const a=screen('03   Reorder and edit loop items',0,924);
const items=dialog(a,'Places to stop',260,161,760,518);
const list=frame(items,'Item list',26,82,218,272,white);
['Clifden Bay','Twelve Bens','Dog’s Bay'].forEach((value,i)=>{
  const y=i*44;
  const entry=frame(list,i===1?'Selected item':'Item',0,y,218,42,i===1?blue:white,4);
  text(entry,String(i+1),12,13,12,i===1?white:gray);text(entry,value,42,12,14,i===1?white:ink,'Medium');
});
stroke(rect(list,'Add item',0,154,218,38,white,4),blue);icon(list,'add',62,165,blue);
text(list,'Add item',87,165,13,blue,'Medium');
text(items,'Item 2 of 3',270,93,15,ink,'Semi Bold');
icon(items,'up',600,100);icon(items,'down',633,100);icon(items,'copy',667,95);icon(items,'trash',706,95,'#b32d2e');
rect(items,'Divider',270,131,464,1,light);
field(items,'STOP NAME','Twelve Bens',270,156,464,48,true);
rect(items,'Caret',366,193,1,18,blue);
field(items,'DESCRIPTION','Mountain trail',270,248,464,60);
field(items,'LINK','/destinations/twelve-bens',270,351,464);
const b=screen('04   Make a local copy of a shared list',1360,924);
const copy=dialog(b,'Related routes',292,255,696,330);
text(copy,'This list is shared across the site. Make a copy to edit it on this page.',26,88,15,gray);
text(copy,'Future changes to the original list will no longer appear here.',26,114,15,gray);
btn(copy,'Use a local copy',26,168,127,'outline');
copy.children.find(n=>n.name==='Apply changes').opacity=0.42;
// Shared controls for the three button-link states.
function modes(external,x){
  const c=comp('Link type / '+(external?'External':'Internal'),x,1430,172,38,'#f0f0f1');
  c.cornerRadius=5;
  stroke(rect(c,'Selected',external?86:3,3,83,32,white,3),'#e2e2e2');
  text(c,'Internal',20,11,13,external?gray:blue,external?'Regular':'Medium');
  text(c,'External',101,11,13,external?blue:gray,external?'Medium':'Regular');
  return c;
}
function newTab(enabled,x){
  const c=comp('Open in a new tab / '+(enabled?'On':'Off'),x,1510,210,24,white);
  const pill=rect(c,'Switch',0,3,32,18,enabled?blue:white,9);
  if(!enabled) stroke(pill,'#868b90');
  dot(c,'Thumb',enabled?17:3,6,12,enabled?white:ink);
  text(c,'Open in a new tab',41,4,13);
  return c;
}
const internalMode=modes(false,0), externalMode=modes(true,230);
const tabOn=newTab(true,0), tabOff=newTab(false,230);
const typeMenu=comp('Content type / Expanded menu',500,1430,228,184,white);
typeMenu.cornerRadius=4;stroke(typeMenu,'#949494');
text(typeMenu,'Pages',15,12);text(typeMenu,'Posts',15,47);
rect(typeMenu,'Divider',1,76,226,1,light);
text(typeMenu,'Custom post types',15,87,12,gray,'Semi Bold');
text(typeMenu,'Locations',30,113);
rect(typeMenu,'Selected type',4,142,220,35,'#f0f6fc',3);
path(typeMenu,'Selected',12,155,'M0 5 L4 9 L12 0',null,blue);
text(typeMenu,'Trips',30,150,14,blue,'Medium');
function tripForm(s,mode){
  const find=mode==='search', external=mode==='external';
  const h=find?774:external?592:618;
  const m=dialog(s,'Trip overview',260,(840-h)/2,760,h);
  field(m,'TITLE','The coast road',26,73,708,48);
  text(m,'Reset',26,155,13,blue,'Medium');
  text(m,'Introduction · Edit formatted text on the canvas.',26,192,14,gray);
  field(m,'BUTTON LABEL','View itinerary',26,235,708,48);
  text(m,'BUTTON LINK',26,333,12,gray,'Semi Bold');
  use(m,external?externalMode:internalMode,26,357);
  const y=408;
  if(find){
    const select=frame(m,'Content type',26,y,228,42,white,3);
    stroke(select,'#898d92');text(select,'Trips',13,12,14);icon(select,'down',199,18);
    stroke(rect(m,'Search by title or enter a path',262,y,472,42,white,3),blue,2);
    text(m,'Coast',275,y+12,14);rect(m,'Caret',315,y+12,1,18,blue);
    icon(m,'close',706,y+15,gray);
    const results=frame(m,'Trips matching Coast',26,y+51,708,177,white,3);
    stroke(results,light);
    const rows=[['Coast road itinerary','/trips/coast-road-itinerary/'],['Coastal walks in Connemara','/trips/coastal-walks/'],['Wild Atlantic coast','/trips/wild-atlantic-coast/']];
    rows.forEach(([title,url],i)=>{
      const r=frame(results,title,1,1+58*i,706,58,i===0?'#f0f6fc':white);
      text(r,title,13,8,14,ink,'Semi Bold');text(r,url,13,31,12,gray);
      if(i<2)rect(r,'Separator',0,57,706,1,light);
    });
  }else if(external){
    stroke(rect(m,'External URL',26,y,708,42,white,3),blue,2);
    text(m,'https://www.discoverireland.ie/galway',39,y+12,14);
  }else{
    const selected=frame(m,'Selected page',26,y,708,66,white,3);
    stroke(selected,'#898d92');icon(selected,'link',14,24,gray);
    text(selected,'Coast road itinerary',44,11,14,ink,'Semi Bold');
    text(selected,'/ireland/coast-road/itinerary',44,35,13,gray);
    text(selected,'Change',643,24,13,blue,'Medium');
  }
  const toggle=use(m,external?tabOn:tabOff,26,h-126);
  if(find){toggle.opacity=0.5;text(m,'Keep current link',473,h-122,13,blue,'Medium');}
  text(m,'Remove link',605,h-122,13,'#b32d2e','Medium');
  text(m,'Reset',698,h-122,13,blue,'Medium');
  if(find)m.children.find(n=>n.name==='Apply changes').opacity=0.42;
  return m;
}
tripForm(screen('05   Edit this component only',0,1848),'selected');
const settings=screen('06   Change the number of results',1360,1848);
const query=dialog(settings,'Latest stories',292,213,696,414);
text(query,'These settings apply to this loop only. Edit the original posts to change their',26,87,15,gray);
text(query,'content.',26,112,15,gray);
field(query,'NUMBER OF POSTS','3',26,173,644,44,true);
text(query,'Use preset',26,257,13,blue,'Medium');
tripForm(screen('07   Find an internal link by content type',0,2772),'search');
tripForm(screen('08   Open an external link in a new tab',1360,2772),'external');
return page.children.map(n=>[n.name,n.id]);
