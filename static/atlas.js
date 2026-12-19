const map=L.map('map',{worldCopyJump:true,minZoom:2,maxBounds:[[-85,-540],[85,540]],maxBoundsViscosity:.8}).setView([25,8],2);
const mapLayers={
 street:L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',{attribution:'Tiles &copy; Esri — World Street Map',maxZoom:19}),
 dark:L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',{attribution:'Tiles &copy; Esri — Dark Gray Canvas',maxZoom:16}),
 topo:L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',{attribution:'Tiles &copy; Esri — World Topographic Map',maxZoom:19}),
 satellite:L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{attribution:'Tiles &copy; Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community',maxZoom:19})
};
let activeMapStyle='street';mapLayers.street.addTo(map);
const pointLayers={webcams:L.layerGroup(),germany:L.layerGroup(),northsea:L.layerGroup(),usa:L.layerGroup(),harbors:L.layerGroup(),autobahn:L.layerGroup(),radio:L.layerGroup(),airports:L.layerGroup(),windy:L.layerGroup(),space:L.layerGroup(),sights:L.layerGroup(),nature:L.layerGroup(),digitrafficShips:L.layerGroup(),digitrafficTrains:L.layerGroup()};
const loadedPointLayers=new Set();
let flightMarkers=[];
const $=id=>document.getElementById(id);

// Länderfilter entfernt: Kameras werden unabhängig vom Land weltweit gesucht.
$('mapStyle').addEventListener('change',e=>{
 const style=e.target.value;if(!mapLayers[style])return;
 if(map.hasLayer(mapLayers[activeMapStyle]))map.removeLayer(mapLayers[activeMapStyle]);
 mapLayers[style].addTo(map);activeMapStyle=style;
 setMessage(({street:'Straßenkarte aktiv.',dark:'Dunkle Kartenansicht aktiv.',topo:'Gelände- und Höhenkartenansicht aktiv. Keine echte 3D-Darstellung.',satellite:'Satelliten-/Luftbildansicht aktiv. Die Bilder sind nicht live und können älter sein.'})[style]);
});
let abMarkers=[],finMarkers=[],cityMarkers=[],windyMarkers=[],radioMarkers=[],globalCamMarkers=[];let windyApiKey='';
const FAVORITES_KEY='atlas-live-favorites-v1',FOLDERS_KEY='atlas-live-folders-v1',ASSIGN_KEY='atlas-live-folder-assignments-v1';
let favorites=new Set(),folders=[],folderAssignments={};try{favorites=new Set(JSON.parse(localStorage.getItem(FAVORITES_KEY)||'[]'))}catch{}try{folders=JSON.parse(localStorage.getItem(FOLDERS_KEY)||'[]');if(!Array.isArray(folders))folders=[]}catch{}try{folderAssignments=JSON.parse(localStorage.getItem(ASSIGN_KEY)||'{}')}catch{}
let favoritesOnly=false,activeFolder='all';
function saveFavorites(){try{localStorage.setItem(FAVORITES_KEY,JSON.stringify([...favorites]))}catch{setMessage('Favoriten können in diesem Browser nicht dauerhaft gespeichert werden.')}}
function saveFolders(){try{localStorage.setItem(FOLDERS_KEY,JSON.stringify(folders));localStorage.setItem(ASSIGN_KEY,JSON.stringify(folderAssignments))}catch{setMessage('Ordner konnten nicht gespeichert werden.')}}
function renderFolderBar(){const bar=$('folderBar');bar.innerHTML='';[{id:'all',name:'Alle Kameras'},{id:'favorites',name:'♥ Favoriten'},...folders].forEach(f=>{const b=document.createElement('button');b.type='button';b.className='folderchip'+(activeFolder===f.id?' active':'');b.textContent=f.name;b.onclick=()=>{activeFolder=f.id;renderFolderBar();filterCameraCards()};bar.appendChild(b)});document.querySelectorAll('.folderpick').forEach(p=>{const id=p.closest('.camera')?.dataset.id,assigned=folderAssignments[id]||[];p.innerHTML='<option value="">＋ Ordner zuordnen / entfernen …</option>'+folders.map(f=>'<option value="'+esc(f.id)+'">'+(assigned.includes(f.id)?'✓ ':'＋ ')+esc(f.name)+'</option>').join('')});$('folderHint').textContent=activeFolder==='all'?'Ordner und Favoriten werden lokal in diesem Browser gespeichert.':activeFolder==='favorites'?'Alle Kameras mit Herz-Markierung.':'Ordner: '+(folders.find(f=>f.id===activeFolder)?.name||'')}
function createFolder(){const name=prompt('Name des neuen Kamera-Ordners:');if(!name||!name.trim())return;const clean=name.trim().slice(0,32);if(folders.some(f=>f.name.toLowerCase()===clean.toLowerCase()))return;folders.push({id:'f-'+Date.now().toString(36),name:clean});activeFolder=folders[folders.length-1].id;saveFolders();renderFolderBar();filterCameraCards()}
$('newFolder').onclick=createFolder;$('renameFolder').onclick=()=>{const f=folders.find(x=>x.id===activeFolder);if(!f){setMessage('Wähle zuerst einen eigenen Ordner.');return}const n=prompt('Neuer Name:',f.name);if(n&&n.trim()){f.name=n.trim().slice(0,32);saveFolders();renderFolderBar()}};$('deleteFolder').onclick=()=>{const f=folders.find(x=>x.id===activeFolder);if(!f){setMessage('Wähle zuerst einen eigenen Ordner.');return}if(!confirm('Ordner löschen? Die Kameras bleiben erhalten.'))return;folders=folders.filter(x=>x.id!==f.id);Object.keys(folderAssignments).forEach(k=>folderAssignments[k]=(folderAssignments[k]||[]).filter(x=>x!==f.id));activeFolder='all';saveFolders();renderFolderBar();filterCameraCards()};
renderFolderBar();
function cameraCategory(tag,meta){const t=(tag+' '+meta).toLowerCase();if(t.includes('bestätigter video')||t.includes('player')||t.includes('livestream'))return 'video';if(t.includes('standbild'))return 'still';if(t.includes('autobahn')||t.includes('verkehr')||t.includes('traffic'))return 'traffic';if(t.includes('resort')||t.includes('ski')||t.includes('landschaft'))return 'resort';return 'portal'}
function updateListStamp(){const d=new Date();$('listUpdated').textContent='Liste zuletzt geladen: '+d.toLocaleString('de-DE',{dateStyle:'medium',timeStyle:'short'});}

function esc(s){return String(s??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]))}
function val(o,...paths){for(const p of paths){let x=o;for(const k of p.split('.'))x=x?.[k];if(x!==undefined&&x!==null)return x}return ''}
function setMessage(t){$('message').textContent=t}
function abSetMessage(t){$('abmessage').textContent=t}
function clearMarkers(arr){arr.forEach(m=>{if(map.hasLayer(m))map.removeLayer(m);Object.values(pointLayers).forEach(group=>group.removeLayer(m));});arr.length=0}
function clearList(){ $('autobahnList').innerHTML=''; $('count').textContent='0'; $('cameraFilter').value=''; $('categoryFilter').value='all';favoritesOnly=false;activeFolder='all';renderFolderBar();$('favoritesOnly').classList.remove('selected');$('favoritesOnly').setAttribute('aria-pressed','false');$('favoritesOnly').textContent='☆ Nur Favoriten'; }
function filterCameraCards(){const q=$('cameraFilter').value.trim().toLocaleLowerCase('de'),cat=$('categoryFilter').value;let visible=0;document.querySelectorAll('#autobahnList .camera').forEach(card=>{const id=card.dataset.id,assigned=folderAssignments[id]||[],showText=!q||card.dataset.search.includes(q),showCat=cat==='all'||card.dataset.category===cat,showFav=(!favoritesOnly||favorites.has(id))&&(activeFolder!=='favorites'||favorites.has(id)),showFolder=activeFolder==='all'||activeFolder==='favorites'||assigned.includes(activeFolder);card.hidden=!(showText&&showCat&&showFav&&showFolder);if(!card.hidden)visible++;});$('count').textContent=String(visible);}
$('cameraFilter').addEventListener('input',filterCameraCards);$('categoryFilter').addEventListener('change',filterCameraCards);
$('favoritesOnly').onclick=()=>{favoritesOnly=!favoritesOnly;$('favoritesOnly').classList.toggle('selected',favoritesOnly);$('favoritesOnly').setAttribute('aria-pressed',String(favoritesOnly));$('favoritesOnly').textContent=favoritesOnly?'★ Favoriten aktiv':'☆ Nur Favoriten';filterCameraCards();};
$('resetFilters').onclick=()=>{$('cameraFilter').value='';$('categoryFilter').value='all';favoritesOnly=false;$('favoritesOnly').classList.remove('selected');$('favoritesOnly').setAttribute('aria-pressed','false');$('favoritesOnly').textContent='☆ Nur Favoriten';filterCameraCards();};
// Anfrage-Drossel: max. 3 gleichzeitig je Host, 10-min-Cache, bei 429 warten und bis zu 2x wiederholen
const FETCH_CACHE_MS=600000,fetchCache=new Map(),hostQueues=new Map();
function hostSlot(url){let h;try{h=new URL(url,location.href).host}catch{h='x'}
 let q=hostQueues.get(h);if(!q){q={active:0,waiting:[]};hostQueues.set(h,q)}
 return new Promise(res=>{const go=()=>{q.active++;res(()=>{q.active--;const n=q.waiting.shift();if(n)n()})};q.active<3?go():q.waiting.push(go)})}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function fetchJsonSafe(url,timeoutMs=12000){
 const hit=fetchCache.get(url);if(hit&&Date.now()-hit.t<FETCH_CACHE_MS)return hit.data;
 try{const s=JSON.parse(sessionStorage.getItem('fc:'+url)||'null');if(s&&Date.now()-s.t<FETCH_CACHE_MS){fetchCache.set(url,s);return s.data}}catch{}
 const release=await hostSlot(url);
 try{
  for(let attempt=0;;attempt++){
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs);
   try{
    const res=await fetch(url,{headers:{accept:'application/json'},signal:controller.signal});
    if(res.status>=500&&attempt<2){await sleep(1200*(attempt+1));continue}
    if(res.status===429&&attempt<2){const ra=Number(res.headers.get('retry-after'));await sleep(Number.isFinite(ra)&&ra>0?Math.min(ra,20)*1000:3000*(attempt+1));continue}
    if(!res.ok)throw new Error(res.status===429?'Anbieter drosselt gerade (HTTP 429) – bitte kurz warten':'HTTP '+res.status);
    const data=await res.json(),entry={t:Date.now(),data};fetchCache.set(url,entry);
    try{const txt=JSON.stringify(entry);if(txt.length<400000)sessionStorage.setItem('fc:'+url,txt)}catch{}
    return data;
   }catch(error){if(error.name==='AbortError')throw new Error('Zeitüberschreitung beim Laden');throw error}
   finally{clearTimeout(timer)}
  }
 }finally{release()}
}
function addCameraCard(container,name,meta,onClick,image='',tag='Quelle'){
 const el=document.createElement('div');el.className='camera';
 const baseId=String(name).toLocaleLowerCase('de').replace(/[^a-z0-9]+/g,'-');let id=baseId,suffix=2;while([...container.querySelectorAll('.camera')].some(card=>card.dataset.id===id))id=baseId+'-'+suffix++;
 el.dataset.id=id;el.dataset.category=cameraCategory(tag,meta);el.dataset.search=(name+' '+meta+' '+tag).toLocaleLowerCase('de');
 const img=document.createElement('img');img.className='thumb';img.alt='';
 img.loading='lazy';img.decoding='async';
 if(image){img.onerror=()=>{img.style.visibility='hidden';el.classList.add('dead');el.title='Kamerabild antwortet gerade nicht';};img.src=image;}else{img.style.visibility='hidden';}
 const body=document.createElement('div'),title=document.createElement('div'),detail=document.createElement('div'),badge=document.createElement('span'),fav=document.createElement('button');
 title.className='camname';title.textContent=name;detail.className='cammeta';detail.textContent=meta;badge.className='camtag';badge.textContent=tag;
 fav.type='button';fav.className='favbtn'+(favorites.has(id)?' on':'');fav.textContent=favorites.has(id)?'★':'☆';fav.title=favorites.has(id)?'Favorit entfernen':'Als Favorit speichern';fav.setAttribute('aria-label',fav.title);
 fav.onclick=e=>{e.stopPropagation();if(favorites.has(id))favorites.delete(id);else favorites.add(id);saveFavorites();fav.classList.toggle('on',favorites.has(id));fav.textContent=favorites.has(id)?'★':'☆';fav.title=favorites.has(id)?'Favorit entfernen':'Als Favorit speichern';filterCameraCards();renderFolderBar();};
 const pick=document.createElement('select');pick.className='folderpick';pick.setAttribute('aria-label','Ordner zuordnen');pick.innerHTML='<option value="">＋ In Ordner einsortieren …</option>'+folders.map(f=>'<option value="'+esc(f.id)+'">'+esc(f.name)+'</option>').join('');pick.onchange=e=>{e.stopPropagation();if(!pick.value)return;const arr=folderAssignments[id]||(folderAssignments[id]=[]);if(arr.includes(pick.value)){folderAssignments[id]=arr.filter(x=>x!==pick.value);setMessage('Kamera aus dem Ordner entfernt.')}else{arr.push(pick.value);setMessage('Kamera wurde dem Ordner hinzugefügt.')}saveFolders();pick.value='';renderFolderBar();filterCameraCards()};pick.onclick=e=>e.stopPropagation();
 body.append(title,detail,badge);el.append(img,body,fav,pick);el.onclick=onClick;container.appendChild(el);
}
function renderAutobahn(list){
 updateListStamp();clearMarkers(abMarkers);clearList();
 const container=$('autobahnList');
 const head=document.createElement('div');head.className='note';head.style.cssText='margin:10px 0 6px;color:#ffb020;font-weight:700';head.textContent='AUTOBAHN GMBH · '+list.length;container.appendChild(head);
 $('count').textContent=String(list.length);
 list.forEach(c=>{
  const marker=L.circleMarker([c._lat,c._lon],{radius:6,color:'#ffd27f',weight:2,fillColor:'#c97a1a',fillOpacity:.9}).addTo(pointLayers.autobahn);
  marker.bindPopup('<b>'+esc(c._name)+'</b><br>Autobahn '+esc(c._road)+(c._image?'<img loading="lazy" class="popupimg" src="'+esc(c._image)+'" alt="Aktuelles Kamerabild">':'')+'<p style="font-size:10px;color:#9aacc2">Quelle: Autobahn GmbH / zuständiger Landesanbieter · Ansicht in ATLAS LIVE</p>');
  abMarkers.push(marker);
  addCameraCard(container,c._name,'Autobahn '+c._road,()=>{
   map.setView([c._lat,c._lon],Math.max(map.getZoom(),9));marker.openPopup();
   if(c._image)openCameraView({name:c._name+' · Autobahn '+c._road,url:c._image,imageUrl:c._image,source:'Autobahn GmbH · offizieller Webcam-Datensatz',refreshMs:600000});
  },c._image||'',c._image?'Kamerabild':'Verkehrskamera');
 });
 loadedPointLayers.add('autobahn');
}
const citySources=[
 {name:'Reykjanes – Vulkan-Mosaik live',place:'Island · Reykjanes-Halbinsel · Sundhnúkagígar',lat:63.895,lon:-22.25,url:'https://www.visitreykjanes.is/en/volcano-eruption/eruption-information-everything-you-need-to-know/webcams-from-the-eruption-site',embedUrl:'https://www.youtube-nocookie.com/embed/kXD4A9uFHcg',source:'Visit Reykjanes / RÚV · offizielles öffentliches Kamera-Mosaik; Verfügbarkeit kann sich ändern',category:'video'},
 {name:'Berlin – offizielles Webcam-Portal',place:'Berlin · zwei bestätigte Stadtpanoramen',lat:52.52,lon:13.405,url:'https://www.berlin.de/webcams/',source:'Berlin.de · offizielle Übersicht; RBB-Fernsehzentrum und Rotes Rathaus'},
 {name:'RBB-Fernsehzentrum – Stadtpanorama',place:'Berlin-Westend · Theodor-Heuss-Platz',lat:52.507,lon:13.282,url:'https://www.berlin.de/webcams/4350926-4350835-rbb-fernsehzentrum.html',source:'RBB / Berlin.de · öffentliche schwenkbare Panorama-Webcam'},
 {name:'Rotes Rathaus – Stadtpanorama',place:'Berlin-Mitte · Berliner Rathaus',lat:52.5186,lon:13.4081,url:'https://www.berlin.de/webcams/4350944-4350835-webcam-am-rotes-rathaus.html',source:'RBB / Berlin.de · öffentliche schwenkbare Panorama-Webcam'},
 {name:'RBB Wetter-Webcam – Rotes Rathaus',place:'Berlin-Mitte · aktuelles Wetterbild',lat:52.5186,lon:13.4081,url:'https://www.rbb24.de/wetter/webcam/rathaus.html',source:'RBB24 · öffentliche Wetterkamera-Seite'},
 {name:'Berlin & Umgebung – Webcam-Verzeichnis',place:'Berlin und Brandenburg · öffentliche Stadt- und Landschaftskameras',lat:52.52,lon:13.405,url:'https://www.berlin-webcams.de/webcams/',source:'Webcam-Verzeichnis · Verfügbarkeit je Betreiber unterschiedlich'},
 {name:'511NY – öffentliche Verkehrskameras',place:'Upstate New York und gesamter Bundesstaat',lat:42.6526,lon:-73.7562,url:'https://511ny.org/map',source:'New York State · offizielle Verkehrskarte'},
 {name:'NYSDOT – Traffic Monitoring Cameras',place:'Upstate New York · Bundesstaat New York',lat:42.6526,lon:-73.7562,url:'https://www.dot.ny.gov/divisions/operating/oom/transportation-systems/systems-optimization-section/ny-moves/traffic-cameras',source:'New York State Department of Transportation'},
 {name:'AdirondackRegion – 24 Live-Webcams',place:'Upstate New York · 9 Regionen der Adirondacks',lat:44.2795,lon:-73.9799,url:'https://www.adirondackregion.com/webcams',source:'AdirondackRegion.com · kuratierte Live-/Near-live-Kameras'},
 {name:'Pure Adirondacks – Live-Webcam-Sammlung',place:'Upstate New York · Lake Placid, Tupper Lake, Old Forge und mehr',lat:44.15,lon:-74.2,url:'https://pureadirondacks.com/pages/adirondack-webcams',source:'Pure Adirondacks · Links zu den Kamera-Betreibern'},
 {name:'New York – Live-Webcam-Verzeichnis',place:'New York State · unter anderem Old Forge und Lake Placid',lat:43.8,lon:-74.5,url:'https://www.webcamny.com/en-US',source:'Webcam NY · kuratierte Live-Kamera-Seiten'},
 {name:'Lake George – Webcams',place:'Upstate New York · Lake George',lat:43.4262,lon:-73.7123,url:'https://www.lakegeorge.com/webcams/',source:'LakeGeorge.com · Webcam-Übersicht'},
 {name:'NYC – öffentliche Verkehrskameras',place:'New York City · fünf Boroughs',lat:40.7128,lon:-74.0060,url:'https://www.nyc.gov/html/dot/html/motorist/atis.shtml',source:'NYC DOT · offizielle Verkehrskamera-Informationen'},
 {name:'Alexandria Bay – River View Livecam',place:'Öffentlicher Flussblick · Thousand Islands',lat:44.336,lon:-75.918,url:'https://visitalexbay.org/area-videos/',embedUrl:'https://www.youtube-nocookie.com/embed/XfiHdsxawCY',source:'Alexandria Bay Chamber of Commerce · offizieller aktiver River-View-Livestream',category:'video'},
 {name:'Alexandria Bay – Dock-Kamera',place:'Öffentlicher Hafenblick · Thousand Islands',lat:44.336,lon:-75.918,url:'https://visitalexbay.org/area-videos/',embedUrl:'https://www.youtube-nocookie.com/embed/6DDfSIMfi0c',source:'Alexandria Bay Chamber of Commerce · offizieller aktiver Dock-Livestream',category:'video'},
 {name:'Clayton – Frink Park Riverfront Livecam',place:'Öffentliche Uferansicht · Clayton, NY',lat:44.240,lon:-76.086,url:'https://overlookcams.com/cam/clayton-riverfront/',embedUrl:'https://www.youtube-nocookie.com/embed/3f0KT17hmyk',source:'Cameras of Clayton NY · bestätigter öffentlicher YouTube-Livestream'},
 {name:'Watertown – Public Square Livecam',place:'Öffentlicher Stadtplatz · Watertown, NY',lat:43.9748,lon:-75.9108,url:'https://overlookcams.com/cam/public-square-watertown/',embedUrl:'https://www.youtube-nocookie.com/embed/Zz9hMrxl20I',source:'nny.live · bestätigter öffentlicher YouTube-Livestream'},
 {name:'Dry Hill Ski Area – Pistenkamera',place:'Öffentliche Skipistenansicht · Watertown, NY',lat:43.93,lon:-75.901,url:'https://camstreamer.com/live/stream/257660114-dry-hill-ski-area',embedUrl:'https://camstreamer.com/embed/JEweqzBnXVIybwdvL6ygjnQZx9UkJX0WzwcmoJog?rel=0',source:'Dry Hill Ski Area · öffentlicher Live-Stream',category:'resort'},
 {name:'Watertown International Airport – Webcam',place:'Öffentliche Flughafenansicht · Hounsfield, Jefferson County',lat:43.994,lon:-76.026,url:'https://www.livewebcamstream.com/webcam/watertown-airport-webcam-in-ny-837',embedUrl:'https://livewebcamstream.com/embed/watertown-airport-webcam-in-ny-837',source:'Watertown Airport · öffentlicher Webcam-Stream'},
 {name:'1000 Islands Bridge – Webcam',place:'Öffentlicher Fluss- und Brückenblick · Alexandria Bay',lat:44.35,lon:-75.91,url:'https://webcamlivestream.com/usa/new-york/1000-islands-bridge-alexandria-bay/',source:'Webcam Live Stream · Betreiberseite, Einbettung nicht bestätigt'},
 {name:'NY 3 at I-81 – Verkehrskamera',place:'Watertown · öffentliche Straßenkamera',lat:43.98,lon:-75.91,url:'https://godsviewai.com/world/cameras/ax_opencctv_ny511_ny511-Skyline-14077',embedUrl:'https://godsviewai.com/world/cameras/ax_opencctv_ny511_ny511-Skyline-14077',source:'NY 511 · öffentliche Verkehrskamera, Ansicht über GodsView',category:'traffic',local:false},
 {name:'Brownville – Wetterkamera',place:'Brownville · Blick Richtung New York 12',lat:44.00,lon:-75.98,url:'https://godsviewai.com/world/cameras/ax_opencctv_windy_windy-1793895638',embedUrl:'https://godsviewai.com/world/cameras/ax_opencctv_windy_windy-1793895638',source:'Windy · öffentliche Wetterkamera, Ansicht über GodsView',category:'still',local:false},
 {name:'Sanfords Four Corners – Wetterkamera',place:'Jefferson County · Wetter- und Landschaftsansicht',lat:44.02,lon:-75.90,url:'https://godsviewai.com/world/cameras/ax_windy_1793872271',embedUrl:'https://godsviewai.com/world/cameras/ax_windy_1793872271',source:'Windy · öffentliche Wetterkamera, Ansicht über GodsView',category:'still',local:false},
 {name:'Adams – Wetterkamera',place:'Adams · Jefferson County',lat:43.81,lon:-76.02,url:'https://godsviewai.com/world/cameras/ax_windy_1793872275',embedUrl:'https://godsviewai.com/world/cameras/ax_windy_1793872275',source:'Windy · öffentliche Wetterkamera, Ansicht über GodsView',category:'still',local:false},
 {name:'Copenhagen / Carthage – NY Mesonet',place:'Carthage · Wetterstation mit Kamera',lat:43.98,lon:-75.61,url:'https://godsviewai.com/world/cameras/ax_opencctv_nysmesonet_nysmesonet-nysm-COPE',embedUrl:'https://godsviewai.com/world/cameras/ax_opencctv_nysmesonet_nysmesonet-nysm-COPE',source:'NY Mesonet · öffentliche Wetterkamera, Ansicht über GodsView',category:'still',local:false},
 {name:'Harrisburg – NY Mesonet',place:'Harrisburg · öffentliche Wetterstation',lat:43.82,lon:-75.69,url:'https://godsviewai.com/world/cameras/ax_opencctv_nysmesonet_nysmesonet-nysm-HARR',embedUrl:'https://godsviewai.com/world/cameras/ax_opencctv_nysmesonet_nysmesonet-nysm-HARR',source:'NY Mesonet · öffentliche Wetterkamera, Ansicht über GodsView',category:'still',local:false},
 {name:'Belleville – NY Mesonet',place:'Belleville · öffentliche Wetterstation',lat:43.79,lon:-76.11,url:'https://godsviewai.com/world/cameras/ax_opencctv_nysmesonet_nysmesonet-nysm-BELL',embedUrl:'https://godsviewai.com/world/cameras/ax_opencctv_nysmesonet_nysmesonet-nysm-BELL',source:'NY Mesonet · öffentliche Wetterkamera, Ansicht über GodsView',category:'still',local:false},
 {name:'Philadelphia – NY Mesonet',place:'Philadelphia · öffentliche Wetterstation',lat:44.15,lon:-75.71,url:'https://godsviewai.com/world/cameras/ax_opencctv_nysmesonet_nysmesonet-nysm-PHIL',embedUrl:'https://godsviewai.com/world/cameras/ax_opencctv_nysmesonet_nysmesonet-nysm-PHIL',source:'NY Mesonet · öffentliche Wetterkamera, Ansicht über GodsView',category:'still',local:false}

 ,{name:'Husum – Marktplatz',place:'Deutschland · Husum · Nordsee · aktuelles Standbild',lat:54.485,lon:9.052,url:'https://www.husum-tourismus.de/Service/Wetter-Webcams',imageUrl:'https://www.foto-webcam.eu/webcam/husum-marktplatz/current/720.jpg',refreshMs:300000,source:'Stadt Husum / Foto-Webcam.eu · Standbild, automatisch alle 5 Minuten aktualisiert',category:'still'}
 ,{name:'Husum – Binnenhafen / Hafenklappbrücke',place:'Deutschland · Husum · Nordsee · Binnenhafen',lat:54.485,lon:9.055,url:'https://www.husum-tourismus.de/Service/Wetter-Webcams',imageUrl:'https://www.foto-webcam.eu/webcam/husum-hafenklappbruecke/current/720.jpg',refreshMs:300000,source:'Stadt Husum / Foto-Webcam.eu · Standbild, automatisch alle 5 Minuten aktualisiert',category:'still'}
 ,{name:'Husum – Dockkoog',place:'Deutschland · Husum · Nordsee · Wattenmeer und Deich',lat:54.474,lon:8.976,url:'https://www.husum-tourismus.de/Service/Wetter-Webcams',imageUrl:'https://www.foto-webcam.eu/webcam/husum-dockkoog/current/720.jpg',refreshMs:300000,source:'Stadt Husum / Foto-Webcam.eu · Standbild, automatisch alle 5 Minuten aktualisiert',category:'still'}
 ,{name:'Husum – Schlosspark',place:'Deutschland · Husum · Nordsee · Schlosspark',lat:54.489,lon:9.052,url:'https://www.foto-webcam.eu/webcam/husum-schlosspark/',source:'Stadt Husum / Foto-Webcam.eu · Kamera-Seite',category:'portal'}
 ,{name:'Borkum – Neuer Leuchtturm',place:'Borkum · Nordsee · Inselpanorama',lat:53.588,lon:6.67,url:'https://player.livespotting.com/lsplayer.html?alias=PS_c4cf1',embedUrl:'https://player.livespotting.com/lsplayer.html?alias=PS_c4cf1',source:'Livespotting · öffentlicher Player-Link',category:'video'}
 ,{name:'Norddeich – Hafen',place:'Norddeich · Nordsee · Hafenblick',lat:53.62,lon:7.15,url:'https://player.livespotting.com/lsplayer.html?alias=r9r305wi&ch=pyb3snyw',embedUrl:'https://player.livespotting.com/lsplayer.html?alias=r9r305wi&ch=pyb3snyw',source:'Livespotting · öffentlicher Player-Link',category:'video'}
 ,{name:'Langeoog – Hauptbad',place:'Langeoog · Nordsee · Strand und Meer',lat:53.75,lon:7.48,url:'https://webtv.feratel.com/webtv/?design=v3&cam=3261&pg=5EB12424-7C2D-428A-BEFF-0C9140CD772F',embedUrl:'https://webtv.feratel.com/webtv/?design=v3&cam=3261&pg=5EB12424-7C2D-428A-BEFF-0C9140CD772F',source:'Feratel · öffentlicher Webcam-Player',category:'video'}
 ,{name:'Büsum – Museumshafen',place:'Büsum · Nordsee · Hafen und Leuchtturm',lat:54.13,lon:8.86,url:'https://player.livespotting.tv/jwphls.html?alias=PS_2d664&ch=LS_94c46',embedUrl:'https://player.livespotting.tv/jwphls.html?alias=PS_2d664&ch=LS_94c46',source:'Livespotting · öffentlicher Player-Link',category:'video'}
 ,{name:'Büsum – offizielle Strand- und Hafen-Cams',place:'Büsum · Nordsee · Grünstrand, Familienlagune und Hafen',lat:54.13,lon:8.86,url:'https://www.buesum.de/buesum-erleben/webcams',source:'Tourismus Marketing Service Büsum · offizielle Übersicht mehrerer HD-Livekameras',category:'portal'}
 ,{name:'Nordstrand – Hafen Strucklahnungshörn',place:'Nordstrand · Nordsee · Fährhafen und Wattenmeer',lat:54.49,lon:8.87,url:'https://www.nordstrand.de/wetter-gezeiten/webcam',source:'Nordstrand Tourismus · öffentliche Webcam-Seite',category:'portal'}
 ,{name:'St. Peter-Ording – Strand und Promenade',place:'St. Peter-Ording · Nordsee · Ording, Bad und Promenade',lat:54.31,lon:8.61,url:'https://www.st-peter-ording.de/webcams',source:'Tourismus-Zentrale St. Peter-Ording · offizielle Übersicht mehrerer Webcams',category:'portal'}
 ,{name:'Nordsee – Insel- und Küstenkameras',place:'Nordsee · Amrum, Helgoland, Sylt, Föhr und weitere Inseln',lat:54.6,lon:8.2,url:'https://www.nordseetourismus.de/webcams-an-der-nordsee',source:'Nordsee-Tourismus · regionale Übersicht öffentlicher Betreiber-Webcams',category:'portal'}
 ,{name:'Deutschland – Küsten-Webcams',place:'Deutschland · Nordsee und Ostsee',lat:54.3,lon:8.6,url:'https://www.sea-sight.de/webcams/deutschland',source:'SeaSight · Sammlung öffentlicher Küsten-Webcams und Player',category:'portal'}


 ,{name:'Hamburg – offizielle Webcam-Übersicht',place:'Deutschland · Hamburg · Hafen, Michel und Speicherstadt',lat:53.55,lon:9.99,url:'https://www.hamburg.de/tourismus/hamburg-erkunden/webcam',source:'Hamburg.de · offizielle Übersicht mehrerer Stadt- und Hafen-Webcams',category:'portal'}
 ,{name:'Hamburg – Michel Hafenpanorama',place:'Deutschland · Hamburg · Hafenblick vom Michel',lat:53.548,lon:9.979,url:'https://www.hamburg.de/tourismus/hamburg-erkunden/webcam/michel-339164',source:'Hamburg.de / St. Michaelis · offizieller HD-Livestream (2-Minuten-Player auf Betreiberseite)',category:'portal',local:true}
 ,{name:'Hamburg – Speicherstadt und Kontorhausviertel',place:'Deutschland · Hamburg · Speicherstadt',lat:53.545,lon:9.999,url:'https://www.hamburg.de/tourismus/hamburg-erkunden/webcam/speicherstadt-339168',source:'Hamburg.de · offizieller 24/7-Livestream (Player auf Betreiberseite)',category:'portal',local:true}
 ,{name:'Hamburg – Hafen und Dockland',place:'Deutschland · Hamburg · Elbe und Cruise Center Altona',lat:53.546,lon:9.94,url:'https://www.hamburg.de/tourismus/hamburg-erkunden/webcam/live-webcam-hamburger-hafen-339146',source:'Hamburg.de · offizieller Hafen-Livestream (Player auf Betreiberseite)',category:'portal',local:true}
 ,{name:'Kiel – Förde und Hafen',place:'Deutschland · Kiel · Förde, Fähr- und Kreuzfahrtterminals',lat:54.323,lon:10.14,url:'https://webtv.feratel.com/webtv/?cam=3375&design=v5&pg=5EB12424-7C2D-428A-BEFF-0C9140CD772F',embedUrl:'https://webtv.feratel.com/webtv/?cam=3375&design=v5&pg=5EB12424-7C2D-428A-BEFF-0C9140CD772F',source:'Port of Kiel / Feratel · öffentlicher Webcam-Player',category:'video'}
 ,{name:'Kiel – Schwedenkai',place:'Deutschland · Kiel · Schwedenkai und Innenstadt',lat:54.322,lon:10.135,url:'https://cm.livespotting.com/v1/player/c61cba4f-68a3-488e-b2e4-ffb8e182794f/b80c51ef-5da6-49e0-bf9e-617d1e78cf22/f8e142dd-b175-4a1d-bd94-29a064696a0d',embedUrl:'https://cm.livespotting.com/v1/player/c61cba4f-68a3-488e-b2e4-ffb8e182794f/b80c51ef-5da6-49e0-bf9e-617d1e78cf22/f8e142dd-b175-4a1d-bd94-29a064696a0d',source:'Port of Kiel / Livespotting · öffentlicher Player-Link',category:'video'}
 ,{name:'Kiel – Hafenhaus',place:'Deutschland · Kiel · Schwedenkai und Norwegenkai',lat:54.322,lon:10.135,url:'https://www.portofkiel.com/webcam.html',source:'Port of Kiel · offizielle Webcam-Seite',category:'portal'}

 ,{name:'Fineview – St. Lawrence River Webcam',place:'USA · New York · Wellesley Island · nahe La Fargeville',lat:44.28725,lon:-76.01133,url:'https://www.fvny.us/',source:'Fineview / fvny.us · öffentlicher Live-Webcam-Link; Einbettung nicht bestätigt',category:'portal',local:true}
 ,{name:'Alexandria Bay – Chamber River View Stream',place:'USA · New York · Alexandria Bay · St. Lawrence River',lat:44.3360,lon:-75.9180,url:'https://visitalexbay.org/area-videos/',source:'Alexandria Bay Chamber of Commerce · offizielle Seite; öffentlicher Player wird dort verlinkt',category:'portal',local:true}
 ,{name:'Alexandria Bay – Dock Camera',place:'USA · New York · Alexandria Bay · Dock',lat:44.3325,lon:-75.9185,url:'https://visitalexbay.org/area-videos/',source:'Alexandria Bay Chamber of Commerce · offizielle Seite; öffentlicher Player wird dort verlinkt',category:'portal',local:true}
];
const regionalSources=[
 {name:'Thousand Islands – öffentliche Webcam-Übersicht',place:'Region La Fargeville · Alexandria Bay und Clayton',lat:44.18,lon:-75.93,url:'https://1000islandslive.com/live-cams/',source:'1000 Islands Live · Betreiberübersicht',category:'portal',local:false},
 {name:'New York 511 – Verkehrskameras',place:'Jefferson County und North Country · regionale Verkehrskarte',lat:44.18,lon:-75.93,url:'https://511ny.org/map',source:'New York State · offizielles Verkehrsportal',category:'traffic',local:false},
 {name:'Jefferson County – Wetter-Webcams',place:'Nördlich von Watertown · regionale Wetteransichten',lat:44.02,lon:-75.92,url:'https://hmienterprises.com/webcam/',source:'HMI Enterprises · öffentliche Wetter-Standbilder, Updates tagsüber',category:'still',local:false},
 {name:'Watertown – Kameraübersicht',place:'Jefferson County · Public Square, Dry Hill und Flughafen',lat:43.9748,lon:-75.9108,url:'https://www.webcamny.com/en-US/category/watertown',source:'Webcam NY · Verzeichnis öffentlicher Kameras',category:'portal',local:false},
 {name:'New York State – Webcam-Verzeichnis',place:'North Country und Adirondacks · regionale Übersicht',lat:44.18,lon:-75.93,url:'https://www.webcamny.com/en-US',source:'Webcam NY · kuratiertes öffentliches Verzeichnis',category:'portal',local:false},
 {name:'Adirondacks – Webcam-Übersicht',place:'Adirondack Region · Lake Placid, Old Forge und mehr',lat:44.18,lon:-75.93,url:'https://www.adirondackregion.com/webcams',source:'AdirondackRegion · Betreiberlinks, Status je Kamera unterschiedlich',category:'portal',local:false},
 {name:'Clayton & Thousand Islands – zusätzliche Webcam-Sammlung',place:'Clayton und St. Lawrence River · mehrere öffentliche Ansichten',lat:44.24,lon:-76.08,url:'https://www.1000islandswebcams.com/',source:'1000 Islands Webcams · Sammlung verschiedener Ansichten; einzelne Feeds können ausfallen',category:'portal',local:false},
 {name:'La Fargeville – Wetter & Regenradar',place:'La Fargeville · lokale Wettervorhersage und Radar',lat:44.18,lon:-75.96,url:'https://forecast.weather.gov/MapClick.php?lat=44.194&lon=-75.9655',source:'National Weather Service · offizieller lokaler Wetterbericht und Radarlink',category:'portal',local:false},
 {name:'La Fargeville – Verkehrslage',place:'La Fargeville und Umgebung · Verkehrsmeldungen',lat:44.18,lon:-75.96,url:'https://511ny.org/map',source:'New York 511 · offizielle Verkehrskarte; Kameraabdeckung je Straße unterschiedlich',category:'traffic',local:false},
 {name:'La Fargeville – Wetterstationen & Beobachtungen',place:'La Fargeville · Messwerte aus umliegenden offiziellen Stationen',lat:44.18,lon:-75.96,url:'https://forecast.weather.gov/obslocal.php?local_place=La+Fargeville+NY&offset=14400&warnzone=NYZ007&zoneid=EDT',source:'National Weather Service · Beobachtungen umliegender Wetterstationen, keine Webcam',category:'portal',local:false}
,
 {name:'Weltweite öffentliche Kamerakarte – OpenCam',place:'Weltweit · öffentliche Straßen-, Wetter-, Hafen- und Stadtkameras',lat:20,lon:0,url:'https://opencam.live/',source:'OpenCam · internationale öffentliche Kameraübersicht, Verfügbarkeit je Feed unterschiedlich',category:'portal',local:false},
 {name:'Weltweite öffentliche Kameras – OpenCCTV',place:'Weltweit · Verkehr, Wetter, Häfen, Flughäfen und Natur',lat:20,lon:0,url:'https://opencctv.org/open-cameras',source:'OpenCCTV · Verzeichnis öffentlich freigegebener Kameras',category:'portal',local:false},
 {name:'Internationale Live-Webcams – Overlook Cams',place:'92 Länder · Städte, Strände, Häfen, Skigebiete und Natur',lat:20,lon:0,url:'https://overlookcams.com/',source:'Overlook Cams · öffentliches Webcam-Verzeichnis; Streams können offline gehen',category:'portal',local:false},
 {name:'Live-Webcams aus vielen Ländern',place:'Weltweit · Städte, Strände, Natur, Bahn und Häfen',lat:20,lon:0,url:'https://livepublicwebcams.com/de/',source:'LivePublicWebcams · öffentliche YouTube-Livestreams, zuletzt laut Anbieter geprüft am 4. Oktober 2026',category:'portal',local:false},
 {name:'Internationale Hafen-Webcams',place:'Hamburg, Kiel, Warnemünde, Genua, Barcelona, Miami und mehr',lat:53.55,lon:9.99,url:'https://kreuzfahrtradar24.de/webcams/',source:'Kreuzfahrtradar24 · Links zu öffentlichen Hafen-Webcams',category:'portal',local:false},
 {name:'Expeditionsschiffe – Bordkameras live',place:'Öffentliche Bugkameras der HANSEATIC-Expeditionsschiffe',lat:0,lon:0,url:'https://www.hl-cruises.de/flotte/expeditionsschiffe/schiffsrundgang/webcam-schiffsposition',source:'Hapag-Lloyd Cruises · offizielle öffentliche Bord-Webcams',category:'video',local:false},
 {name:'Internationale Webcam-Sammlung – Scenic Views',place:'72 Länder und Gebiete · Landschaft, Küsten und Städte',lat:20,lon:0,url:'https://iicsm.com/views/',source:'Scenic Views · internationales Verzeichnis; viele Kameras öffnen beim Betreiber',category:'portal',local:false},
 {name:'Windy – weltweite Webcam-Karte',place:'Weltweit · Live-Bilder nach Ort, Land und Kategorie',lat:20,lon:0,url:'https://www.windy.com/webcams',source:'Windy · offizielle Webcam-Karte; API-Marker benötigen einen eigenen API-Key',category:'portal',local:false},
 {name:'Windy – Hafen- und Küstenkameras',place:'Weltweit · Häfen, Küsten, Strände und Flüsse',lat:20,lon:0,url:'https://www.windy.com/webcams',source:'Windy · Webcam-Karte, Filter nach Port / Coast / Beach',category:'portal',local:false},
 {name:'World Port Cams – Hafen- und Marina-Livebilder',place:'30 Länder · Häfen, Marinas und Schiffsverkehr',lat:20,lon:0,url:'https://worldportcams.com/en',source:'World Port Cams · öffentliche Hafen-Webcams und Schiffsansichten',category:'portal',local:false},
 {name:'SeeTheView – Boot- und Schiffs-Webcams',place:'Weltweit · öffentliche Boot-, Hafen- und Schiffsansichten',lat:20,lon:0,url:'https://seetheview.com/cams/category/boats',source:'SeeTheView · Sammlung öffentlicher Boat-Cams',category:'portal',local:false},
 {name:'WorldCams – Bord- und Hafen-Webcams',place:'Weltweit · Fähren, Schiffe und Kreuzfahrthäfen',lat:20,lon:0,url:'https://worldcams.tv/ships/',source:'WorldCams · Schiffs- und Hafen-Webcam-Verzeichnis',category:'portal',local:false},
 {name:'CruisingEarth – echte Bord-Webcams',place:'Internationale Reedereien · verfügbare Schiffskameras',lat:20,lon:0,url:'https://www.cruisingearth.com/ship-webcams/',source:'CruisingEarth · Verzeichnis von Reedereien mit öffentlichen Bordkameras',category:'portal',local:false},
 {name:'EarthLive – Häfen und Marinas',place:'Weltweit · Hafenbecken, Marinas und Schifffahrtswege',lat:20,lon:0,url:'https://earthlive.tv/interests/harbours-and-marinas',source:'EarthLive · öffentliche Hafen- und Marina-Webcams',category:'portal',local:false}];
const worldSources=[
 {name:'Niagara Falls – Horseshoe Falls Livecam',place:'Kanada · Ontario · Niagara Falls · kanadische Seite',lat:43.0781,lon:-79.0823,url:'https://www.visitniagarafalls.com/niagara-falls-live',embedUrl:'https://www.youtube-nocookie.com/embed/qx7gry390YA',source:'EarthCam via Niagara Falls Tourism · öffentlicher Livestream der kanadischen Horseshoe Falls',category:'video',local:false},
 {name:'Las Vegas – Welcome Sign Livecam',place:'USA · Nevada · Las Vegas · Welcome to Fabulous Las Vegas Sign',lat:36.0822,lon:-115.1728,url:'https://www.earthcam.com/usa/nevada/lasvegas/',embedUrl:'https://www.earthcam.com/usa/nevada/lasvegas/',source:'EarthCam · öffentliche Livecam am Welcome-Schild von Las Vegas; Einbettung kann vom Anbieter eingeschränkt sein',category:'video',local:false},
 {name:'EarthCam – Weltweite Livekameras',place:'Weltweit · Städte, Sehenswürdigkeiten und Plätze',lat:40.7128,lon:-74.0060,url:'https://www.earthcam.com/',source:'EarthCam · internationales Webcam-Portal',category:'portal',local:false},
 {name:'SkylineWebcams – Weltweite Ansichten',place:'Weltweit · Städte, Küsten, Plätze und Natur',lat:41.9028,lon:12.4964,url:'https://www.skylinewebcams.com/',source:'SkylineWebcams · internationales Webcam-Verzeichnis',category:'portal',local:false},
 {name:'Webcamtaxi – Live-Webcams weltweit',place:'Weltweit · Städte, Strände, Berge und Häfen',lat:48.8566,lon:2.3522,url:'https://www.webcamtaxi.com/',source:'Webcamtaxi · öffentliches Webcam-Verzeichnis',category:'portal',local:false},
 {name:'Webcam Galore – Internationale Sammlung',place:'Weltweit · Städte, Landschaften und Wetter',lat:52.52,lon:13.405,url:'https://www.webcamgalore.com/',source:'Webcam Galore · internationales Verzeichnis',category:'portal',local:false},
 {name:'Explore.org – Natur- und Tierkameras',place:'Weltweit · Wildtiere, Naturreservate und Nester',lat:58.3,lon:-134.4,url:'https://explore.org/livecams',source:'Explore.org · öffentliche Natur-Livestreams',category:'video',local:false},
 {name:'Africam – Wildtierkameras',place:'Südafrika und weitere afrikanische Naturgebiete',lat:-24.0,lon:31.5,url:'https://africam.com/',source:'Africam · öffentliche Safari- und Wildtierkameras',category:'video',local:false},
 {name:'Monterey Bay Aquarium – Livecams',place:'Monterey · Kalifornien, USA',lat:36.618,lon:-121.9,url:'https://www.montereybayaquarium.org/animals/live-cams',source:'Monterey Bay Aquarium · offizielle Tier-Livestreams',category:'video',local:false},
 {name:'San Diego Zoo – Tierkameras',place:'San Diego · Kalifornien, USA',lat:32.7353,lon:-117.149,url:'https://zoo.sandiegozoo.org/live-cams',source:'San Diego Zoo · offizielle Tierkameras',category:'video',local:false},
 {name:'Smithsonian National Zoo – Webcams',place:'Washington, D.C. · USA',lat:38.9296,lon:-77.0497,url:'https://nationalzoo.si.edu/webcams',source:'Smithsonian National Zoo · offizielle Tier-Webcams',category:'video',local:false},
 {name:'Cornell Lab – Vogelkameras',place:'Ithaca · New York, USA',lat:42.45,lon:-76.48,url:'https://www.allaboutbirds.org/cams/',source:'Cornell Lab of Ornithology · öffentliche Vogelkameras',category:'video',local:false},
 {name:'US National Park Service – Webcams',place:'USA · Nationalparks und Landschaften',lat:39.0,lon:-105.5,url:'https://www.nps.gov/subjects/air/webcams.htm',source:'National Park Service · offizielle Park-Webcams',category:'portal',local:false},
 {name:'Yellowstone – Park-Webcams',place:'Wyoming, Montana und Idaho · USA',lat:44.6,lon:-110.5,url:'https://www.nps.gov/yell/learn/photosmultimedia/webcams.htm',source:'National Park Service · Yellowstone-Webcams',category:'portal',local:false},
 {name:'Glacier National Park – Webcams',place:'Montana · USA',lat:48.7,lon:-113.8,url:'https://www.nps.gov/glac/learn/photosmultimedia/webcams.htm',source:'National Park Service · Park-Webcams',category:'portal',local:false},
 {name:'Yosemite – Parkkameras',place:'Kalifornien · USA',lat:37.7456,lon:-119.5936,url:'https://www.nps.gov/yose/learn/photosmultimedia/webcams.htm',source:'National Park Service · Yosemite-Webcams',category:'portal',local:false},
 {name:'Grand Canyon – Park-Webcams',place:'Arizona · USA',lat:36.0544,lon:-112.14,url:'https://www.nps.gov/grca/learn/photosmultimedia/webcams.htm',source:'National Park Service · Grand-Canyon-Webcams',category:'portal',local:false},
 {name:'Alaska 511 – Straßenkameras',place:'Alaska · USA',lat:61.2,lon:-149.9,url:'https://511.alaska.gov/',source:'Alaska Department of Transportation · Verkehrskarte und Kameras',category:'traffic',local:false},
 {name:'Caltrans QuickMap – Verkehrskameras',place:'Kalifornien · USA',lat:36.7783,lon:-119.4179,url:'https://quickmap.dot.ca.gov/',source:'Caltrans · offizielle Verkehrskarte mit Kamera-Layern',category:'traffic',local:false},
 {name:'Oregon TripCheck – Straßenkameras',place:'Oregon · USA',lat:44.0,lon:-120.5,url:'https://www.tripcheck.com/',source:'Oregon Department of Transportation · Straßenkamera-Portal',category:'traffic',local:false},
 {name:'Washington State DOT – Kamerakarte',place:'Washington State · USA',lat:47.4,lon:-120.7,url:'https://wsdot.com/Travel/Real-time/Map/',source:'Washington State DOT · Verkehrskameras',category:'traffic',local:false},
 {name:'Colorado COtrip – Kameras',place:'Colorado · USA',lat:39.0,lon:-105.5,url:'https://www.cotrip.org/',source:'Colorado DOT · Verkehrskarte und Kameras',category:'traffic',local:false},
 {name:'Utah UDOT Traffic – Kameras',place:'Utah · USA',lat:39.3,lon:-111.7,url:'https://udottraffic.utah.gov/',source:'Utah DOT · Verkehrskameras',category:'traffic',local:false},
 {name:'Florida 511 – Verkehrskameras',place:'Florida · USA',lat:27.8,lon:-81.7,url:'https://fl511.com/',source:'Florida Department of Transportation · Verkehrskameras',category:'traffic',local:false},
 {name:'Ontario 511 – Straßenkameras',place:'Ontario · Kanada',lat:50.0,lon:-85.0,url:'https://511on.ca/',source:'Ontario Ministry of Transportation · Verkehrskameras',category:'traffic',local:false},
 {name:'DriveBC – Straßenkameras',place:'British Columbia · Kanada',lat:53.7,lon:-127.6,url:'https://www.drivebc.ca/',source:'British Columbia Ministry of Transportation · Straßenkameras',category:'traffic',local:false},
 {name:'Québec 511 – Kameras',place:'Québec · Kanada',lat:52.0,lon:-71.0,url:'https://www.quebec511.info/',source:'Québec 511 · offizielle Verkehrskarte und Kameras',category:'traffic',local:false},
 {name:'Traffic England – Verkehrskameras',place:'England · Vereinigtes Königreich',lat:52.5,lon:-1.5,url:'https://www.trafficengland.com/',source:'National Highways · Verkehrskarte und Kameraansichten',category:'traffic',local:false},
 {name:'National Highways – Verkehrsinformationen',place:'England · Vereinigtes Königreich',lat:51.5,lon:-0.1,url:'https://nationalhighways.co.uk/travel-updates/',source:'National Highways · offizielle Verkehrsinformationen',category:'traffic',local:false},
 {name:'Traffic Scotland – Kameras',place:'Schottland · Vereinigtes Königreich',lat:56.5,lon:-4.2,url:'https://www.traffic.gov.scot/',source:'Transport Scotland · Verkehrskarte und Kameras',category:'traffic',local:false},
 {name:'Traffic Wales – Straßenkameras',place:'Wales · Vereinigtes Königreich',lat:52.3,lon:-3.7,url:'https://traffic.wales/',source:'Traffic Wales · offizielle Verkehrskarte',category:'traffic',local:false},
 {name:'Transport Infrastructure Ireland – Verkehr',place:'Irland · landesweite Straßen',lat:53.3,lon:-8.0,url:'https://www.tii.ie/roads-tolling/operations/traffic-management/',source:'Transport Infrastructure Ireland · Verkehrsmanagement und Kamera-Infos',category:'traffic',local:false},
 {name:'Norwegen – Vegvesen Verkehrskarte',place:'Norwegen · Straßen und Gebirgspässe',lat:61.0,lon:8.0,url:'https://www.vegvesen.no/trafikk/',source:'Norwegian Public Roads Administration · Straßenkameras',category:'traffic',local:false},
 {name:'Schweden – Trafikverket Verkehr',place:'Schweden · Straßen und Verkehr',lat:60.1,lon:18.6,url:'https://www.trafikverket.se/trafikinformation/vag/',source:'Trafikverket · offizielle Verkehrsinformationen und Kameras',category:'traffic',local:false},
 {name:'Island – Umferdin Verkehrskarte',place:'Island · Straßen und Wetter',lat:64.9,lon:-18.6,url:'https://umferdin.is/',source:'Icelandic Road and Coastal Administration · Straßenkameras',category:'traffic',local:false},
 {name:'Niederlande – Rijkswaterstaat Verkehr',place:'Niederlande · Autobahnen und Wasserwege',lat:52.1,lon:5.3,url:'https://www.rijkswaterstaat.nl/wegen/verkeersinformatie-en-werkzaamheden',source:'Rijkswaterstaat · Verkehrsinformationen und Kameraansichten',category:'traffic',local:false},
 {name:'Deutschland – Autobahn-Verkehrskarte',place:'Deutschland · Autobahnen bundesweit',lat:51.2,lon:10.4,url:'https://www.autobahn.de/verkehrsmeldungen',source:'Die Autobahn GmbH · Verkehrsinformationen und Kameras',category:'traffic',local:false},
 {name:'Österreich – ASFINAG Webcams',place:'Österreich · Autobahnen und Alpenrouten',lat:47.6,lon:14.1,url:'https://www.asfinag.at/verkehr-sicherheit/webcams/',source:'ASFINAG · offizielle Straßen-Webcams',category:'traffic',local:false},
 {name:'Frankreich – Bison Futé Verkehr',place:'Frankreich · landesweite Verkehrsübersicht',lat:46.2,lon:2.2,url:'https://www.bison-fute.gouv.fr/',source:'Bison Futé · offizielles Verkehrsportal',category:'traffic',local:false},
 {name:'Spanien – DGT Verkehrskarte',place:'Spanien · Straßen und Autobahnen',lat:40.4,lon:-3.7,url:'https://www.dgt.es/',source:'Dirección General de Tráfico · offizielle Verkehrsinformationen',category:'traffic',local:false},
 {name:'Portugal – Infraestruturas de Portugal',place:'Portugal · Straßen- und Verkehrsinformationen',lat:39.5,lon:-8.0,url:'https://www.infraestruturasdeportugal.pt/',source:'Infraestruturas de Portugal · offizielles Verkehrsportal',category:'traffic',local:false},
 {name:'Schweiz – Schweiz Tourismus Webcams',place:'Schweiz · Alpen, Seen und Bergorte',lat:46.8,lon:8.2,url:'https://www.myswitzerland.com/en-us/experiences/summer/water-sports/webcams/',source:'My Switzerland · Webcam-Übersicht',category:'portal',local:false},
 {name:'Österreich – Feratel Livecams',place:'Österreich und Alpenraum · Berge und Orte',lat:47.3,lon:11.4,url:'https://www.feratel.com/en/webcams.html',source:'Feratel · Livecam-Verzeichnis',category:'portal',local:false},
 {name:'Japan – NEXCO Central Verkehr',place:'Japan · Straßen und Autobahnen',lat:36.2,lon:138.3,url:'https://www.c-nexco.co.jp/en/',source:'NEXCO Central · offizielles Straßenportal',category:'traffic',local:false},
 {name:'Singapur – LTA Verkehrskameras',place:'Singapur · Stadt und Schnellstraßen',lat:1.3521,lon:103.8198,url:'https://onemotoring.lta.gov.sg/content/onemotoring/home/driving/traffic_information/traffic-cameras.html',source:'Land Transport Authority · offizielle Verkehrskameras',category:'traffic',local:false},
 {name:'Hongkong – Transport Department CCTV',place:'Hongkong · Straßen und Tunnel',lat:22.3193,lon:114.1694,url:'https://www.td.gov.hk/en/transport_in_hong_kong/its/traffic_cctv/index.html',source:'Hong Kong Transport Department · öffentliche Verkehrskameras',category:'traffic',local:false},
 {name:'Taiwan – Freeway Traffic Cameras',place:'Taiwan · Autobahnen und Städte',lat:23.7,lon:121.0,url:'https://1968.freeway.gov.tw/',source:'Taiwan Freeway Bureau · Verkehrskarte und Kameras',category:'traffic',local:false},
 {name:'Südkorea – ITS Verkehrsinformationen',place:'Südkorea · landesweite Straßen',lat:36.5,lon:127.8,url:'https://www.its.go.kr/',source:'Korea ITS · öffentliches Verkehrsportal',category:'traffic',local:false},
 {name:'Neuseeland – NZTA Journey Planner',place:'Neuseeland · Straßen und Pässe',lat:-41.0,lon:172.0,url:'https://www.journeys.nzta.govt.nz/traffic/',source:'Waka Kotahi NZTA · Verkehrskameras und Meldungen',category:'traffic',local:false},
 {name:'Australien – NSW Live Traffic',place:'New South Wales · Australien',lat:-31.5,lon:147.0,url:'https://www.livetraffic.com/traffic-cameras',source:'Transport for NSW · offizielle Verkehrskameras',category:'traffic',local:false},
 {name:'Australien – Queensland Traffic',place:'Queensland · Australien',lat:-20.9,lon:142.7,url:'https://qldtraffic.qld.gov.au/',source:'Queensland Government · Verkehrskarte und Kameras',category:'traffic',local:false},
 {name:'World Port Cams – Häfen und Marinas',place:'Weltweit · Häfen, Yachthäfen und Schifffahrtswege',lat:0,lon:0,url:'https://worldportcams.com/en',source:'World Port Cams · öffentliche Hafen-Webcam-Sammlung',category:'portal',local:false},
 {name:'CruisingEarth – Schiffs-Webcams',place:'Weltweit · Kreuzfahrtschiffe und Bordkameras',lat:0,lon:0,url:'https://www.cruisingearth.com/ship-webcams/',source:'CruisingEarth · Verzeichnis öffentlicher Reederei-Webcams',category:'portal',local:false},
 {name:'EarthLive – Häfen und Marinas',place:'Weltweit · Hafenbecken und Marinas',lat:0,lon:0,url:'https://earthlive.tv/interests/harbours-and-marinas',source:'EarthLive · öffentliche Hafen- und Marina-Webcams',category:'portal',local:false}
];
const flightSources=[
 {name:'Flughafen Berlin Brandenburg (BER)',place:'Berlin · Ankünfte und Abflüge',lat:52.3667,lon:13.5033,url:'https://ber.berlin-airport.de/en/flying/departures-arrivals.html',source:'BER · offizielle Flugtafel'},
 {name:'Albany International Airport (ALB)',place:'Upstate New York · Ankünfte und Abflüge',lat:42.7483,lon:-73.8017,url:'https://www.albanyairport.com/flights',source:'Albany Airport · offizielle Flugtafel'}
];
async function loadWindyCams(){
 const key=$('windyKey').value.trim();
 if(!key){$('windyMessage').textContent='Für echte Windy-Kameramarker wird ein eigener API-Key benötigt. Ohne Key kannst du die Windy-Webcam-Karte direkt öffnen.';setMessage('Bitte Windy-API-Key einfügen oder die Windy-Karte öffnen.');return;}
 windyApiKey=key;
 const button=$('windyLoad');button.disabled=true;$('windyMessage').textContent='Lade Windy-Kameras für den sichtbaren Kartenausschnitt …';
 clearMarkers(windyMarkers);clearList();updateListStamp();
 try{
  const b=map.getBounds(),z=Math.max(1,Math.min(18,map.getZoom()));
  const params=new URLSearchParams({northLat:String(b.getNorth()),eastLon:String(b.getEast()),southLat:String(b.getSouth()),westLon:String(b.getWest()),zoom:String(z),include:'categories,images,location,player,urls',lang:'de'});
  const response=await fetch('https://api.windy.com/webcams/api/v3/map/clusters?'+params.toString(),{headers:{'x-windy-api-key':windyApiKey,accept:'application/json'}});
  if(!response.ok)throw new Error(response.status===401||response.status===403?'API-Key ungültig oder nicht freigeschaltet (HTTP '+response.status+').':'Windy API antwortet mit HTTP '+response.status);
  const data=await response.json(),cams=Array.isArray(data)?data:(Array.isArray(data.webcams)?data.webcams:[]);
  const container=$('autobahnList'),head=document.createElement('div');head.className='note';head.style.cssText='margin:10px 0 6px;color:#7be0f4;font-weight:700';head.textContent='WINDY · KAMERAS IM SICHTBAREN KARTENAUSSCHNITT';container.appendChild(head);
  cams.forEach((c,i)=>{
   const loc=c.location||{},lat=Number(loc.latitude),lon=Number(loc.longitude);
   if(!Number.isFinite(lat)||!Number.isFinite(lon))return;
   const title=c.title||('Windy-Webcam '+(i+1)),detail=[loc.city,loc.region,loc.country].filter(Boolean).join(' · ')||'Windy-Webcam';
   const image=c.images?.current?.icon||'',detailUrl=c.urls?.detail||'';
   const live=c.player?.live,embed=typeof live==='string'?live:(live?.embed||'');if(!embed&&!image)return;
   const marker=L.circleMarker([lat,lon],{radius:7,color:'#65d7ef',weight:2,fillColor:'#087eaa',fillOpacity:.95}).addTo(pointLayers.windy);
   marker.bindPopup('<b>'+esc(title)+'</b><br>'+esc(detail)+'<br><small>Windy-Webcam · Player wird in ATLAS LIVE geöffnet.</small>');marker.on('click',()=>openCameraView({name:title,place:detail,url:detailUrl||image,embedUrl:embed,imageUrl:image,source:'Windy Webcams API'}));
   windyMarkers.push(marker);
   addCameraCard(container,title,detail,()=>{map.setView([lat,lon],Math.max(map.getZoom(),10));marker.openPopup();openCameraView({name:title,place:detail,url:detailUrl||image,embedUrl:embed,imageUrl:image,source:'Windy Webcams API'})},image,'Windy-Webcam');
  });
  $('count').textContent=String(cams.length);loadedPointLayers.add('windy');filterCameraCards();
  $('windyMessage').textContent=cams.length+' Windy-Einträge für diesen Kartenausschnitt geladen. Beim Verschieben der Karte erneut auf „laden“ klicken.';
  setMessage(cams.length+' Windy-Kameras geladen. Marker anklicken oder links einen Eintrag öffnen.');
  if(!cams.length)setMessage('In diesem Kartenausschnitt wurden keine Windy-Kameras zurückgegeben. Zoome heraus oder verschiebe die Karte.');
 }catch(error){$('windyMessage').textContent='Windy konnte nicht geladen werden: '+error.message;setMessage('Windy-Webcams: '+error.message);}
 finally{button.disabled=false;}
}
$('windyLoad').onclick=loadWindyCams;
$('windyOpen').onclick=()=>openCameraView({name:'Windy · weltweite Webcam-Karte',url:'https://www.windy.com/webcams',embedUrl:'https://www.windy.com/webcams',source:'Windy · offizielle Webcam-Karte'});
function openOverlay(id){$(id).classList.add('open')}
function openMainMenu(){document.body.classList.add('menu-open');}
function closeMainMenu(){
 document.body.classList.remove('menu-open');
 requestAnimationFrame(()=>{if(typeof map!=='undefined'&&map)map.invalidateSize({pan:false});});
}
$('homeMenuButton').addEventListener('click',()=>{
 closeMainMenu();
 ['radioOverlay','wallOverlay','spaceOverlay','commandOverlay'].forEach(id=>$(id)?.classList.remove('open'));
 $('camviewer')?.classList.remove('open');
 openMainMenu();
});
$('closeMainMenu').addEventListener('click',closeMainMenu);
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMainMenu();});

function closeOverlay(id){$(id).classList.remove('open')}
$('openWall').onclick=()=>{closeMainMenu();buildWall();openOverlay('wallOverlay')};
$('closeWall').onclick=()=>closeOverlay('wallOverlay');
$('wallOverlay').addEventListener('click',e=>{if(e.target===$('wallOverlay'))closeOverlay('wallOverlay')});
function getEmbeddableSources(){
 const all=[...citySources,...regionalSources,...worldSources],seen=new Set();
 return all.filter(c=>{const player=c.embedUrl||c.imageUrl||'';const k=c.name+'|'+player;if(!player||seen.has(k))return false;seen.add(k);return true});
}
function buildWall(){
 const grid=$('wallGrid'),count=Number($('wallCount').value)||4,all=getEmbeddableSources();
 grid.innerHTML='';grid.dataset.count=String(count);
 if(!all.length){grid.innerHTML='<div class="wall-empty">Aktuell sind keine bestätigten Einbettungslinks in der Quellenliste vorhanden. Lade zuerst öffentliche Kameras oder nutze die normale Kameraliste.</div>';return;}
 const shuffled=[...all].sort(()=>Math.random()-.5).slice(0,count);
 shuffled.forEach(c=>{
  const tile=document.createElement('article');tile.className='wall-tile';
  const frame=document.createElement('iframe');frame.src=c.embedUrl||c.imageUrl;frame.title=c.name;frame.loading='lazy';frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';frame.allowFullscreen=true;frame.referrerPolicy='strict-origin-when-cross-origin';
  const label=document.createElement('div');label.textContent=c.name+' · '+c.place;
  tile.append(frame,label);grid.appendChild(tile);
 });
 if(all.length<count){const note=document.createElement('div');note.className='wall-empty';note.textContent='Es gibt derzeit '+all.length+' Quellen mit hinterlegtem Player-Link. Die übrigen Kacheln bleiben frei, bis weitere echte Einbettungslinks geprüft sind.';grid.appendChild(note);}
}
$('wallCount').onchange=buildWall;$('refreshWall').onclick=buildWall;
$('randomCamera').onclick=()=>{
 const all=[...citySources,...regionalSources,...worldSources].filter(c=>c.embedUrl||c.imageUrl),pick=all[Math.floor(Math.random()*all.length)];
 if(!pick){setMessage('Keine Kameradaten geladen.');return;}
 if(pick.local!==false&&Number.isFinite(pick.lat)&&Number.isFinite(pick.lon))map.setView([pick.lat,pick.lon],Math.max(map.getZoom(),7));
 openCameraView(pick);setMessage('Zufallskamera: '+pick.name);
};
$('shareAtlas').onclick=async()=>{
 const c=map.getCenter(),url=new URL(window.location.href);url.hash='map='+c.lat.toFixed(5)+','+c.lng.toFixed(5)+','+map.getZoom();
 try{if(navigator.share){await navigator.share({title:'ATLAS LIVE',text:'Öffentliche Live-Webcams weltweit entdecken',url:url.toString()});}
 else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(url.toString());setMessage('Kartenlink wurde kopiert.');}
 else{window.prompt('Diesen ATLAS-LIVE-Link kopieren:',url.toString());}}
 catch(e){if(e.name!=='AbortError')setMessage('Teilen war in diesem Browser nicht möglich.');}
};
window.addEventListener('keydown',e=>{if(e.key==='Escape')$('wallOverlay').classList.remove('open')});

function getSharedMapView(){
 const match=window.location.hash.match(/^#map=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?),(\d+)$/);
 if(!match)return null;
 const lat=Number(match[1]),lon=Number(match[2]),zoom=Number(match[3]);
 if(!Number.isFinite(lat)||!Number.isFinite(lon)||!Number.isFinite(zoom)||Math.abs(lat)>90||Math.abs(lon)>180)return null;
 return {center:[lat,lon],zoom:Math.max(2,Math.min(18,zoom))};
}
let camRefreshTimer=null;
const PREVIEW_OK=s=>!['missing','dead','error','offline'].includes(String(s||'').toLowerCase());
function frameDoc(inner){return '<!doctype html><html><body style="margin:0;height:100vh;background:#050a12;color:#cfe3f5;font:15px system-ui,sans-serif;display:grid;place-items:center;text-align:center">'+inner+'</body></html>'}
function showFrameImage(url){$('camframe').srcdoc=frameDoc('<img src="'+esc(url)+'" style="max-width:100%;max-height:100vh;object-fit:contain">')}
function showFrameLink(url,title){$('camframe').srcdoc=frameDoc('<div style="padding:24px;max-width:420px"><div style="font-size:42px">📡</div><p style="font-size:17px;font-weight:700;margin:10px 0">'+esc(title||'Live-Kamera')+'</p><p style="opacity:.8">Diese Kamera zeigt ihr Live-Bild nur auf der Seite des Betreibers.</p>'+(url?'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin-top:14px;padding:12px 18px;border-radius:10px;background:#0f5f7f;color:#fff;font-weight:800;text-decoration:none">Live-Bild beim Betreiber öffnen ↗</a>':'')+'</div>')}
function youtubeIdFrom(url){const m=String(url||'').match(/(?:earthlive\.tv\/[^?#]*?\/|youtube\.com\/(?:watch\?v=|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?=$|[-?&#/])/);return m?m[1]:''}
function updateCamTools(){const on=!!currentCatalogCam;['camfav','camshare'].forEach(id=>{const b=$(id);if(b)b.hidden=!on});const f=$('camfav');if(f&&on){const has=!!camFavs[currentCatalogCam.id];f.textContent=has?'★ Gemerkt':'☆ Merken';f.classList.toggle('on',has)}}
function openCameraView(camera){
 if(!camera.catalogId){currentCatalogCam=null;updateCamTools();}
 const frame=$('camframe'),viewer=$('camviewer'),note=$('camviewnote');
 if(camRefreshTimer){clearInterval(camRefreshTimer);camRefreshTimer=null;}
 $('camviewtitle').textContent=camera.name||'Öffentliche Kamera';
 const directPlayer=camera.category!=='portal'&&(camera.embedUrl||camera.imageUrl);
 const sourceLink=camera.url||camera.embedUrl||camera.imageUrl||'';
 const openLink=sourceLink?'<a class="cam-source-link" href="'+esc(sourceLink)+'" target="_blank" rel="noopener noreferrer">Beim Betreiber öffnen ↗</a>':'';
 if(!directPlayer){
  frame.removeAttribute('src');showFrameLink(sourceLink,camera.name);
  note.innerHTML='<strong>Offizielle Betreiberseite</strong><br>Diese Quelle stellt den Stream auf ihrer eigenen Seite bereit oder erlaubt keine sichere Einbettung. '+openLink;
  viewer.classList.add('open');setMessage('Betreiberseite geöffnet – der Stream wird direkt beim Anbieter angezeigt.');return;
 }
 note.innerHTML='<span>Quelle: '+esc(camera.source||'Öffentliche Webcam')+'. '+(camera.imageUrl?'Aktuelles Standbild; automatische Aktualisierung.':'Live-Player, sofern der Anbieter Einbettung zulässt.')+'</span> '+openLink;
 if(camera.imageUrl){
  frame.removeAttribute('src');
  const refresh=()=>showFrameImage(camera.preserveImageUrl?camera.imageUrl:camera.imageUrl+(camera.imageUrl.includes('?')?'&':'?')+'atlas_refresh='+Date.now());
  refresh();if(!camera.preserveImageUrl)camRefreshTimer=setInterval(refresh,camera.refreshMs||300000);
 }else{frame.removeAttribute('srcdoc');frame.src=camera.embedUrl;}
 viewer.classList.add('open');
}
$('camviewback').onclick=()=>$('camviewclose').click();
$('camviewclose').onclick=()=>{$('camviewer').classList.remove('open');$('camframe').removeAttribute('srcdoc');$('camframe').src='about:blank';$('camframe').style.display='block';stopGlobalCamWhep();if(camRefreshTimer){clearInterval(camRefreshTimer);camRefreshTimer=null;}};
$('camviewer').addEventListener('click',e=>{if(e.target===$('camviewer'))$('camviewclose').click()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('camviewer').classList.contains('open'))$('camviewclose').click()});
// v6: eigene Kameraliste (u. a. 2.000+ Fintraffic) erst ab Zoom 9, sonst ueberdeckt sie die Buendelung
const localCamLayer=L.layerGroup();
function syncLocalCamLayer(){const show=map.getZoom()>=9;if(show&&!pointLayers.webcams.hasLayer(localCamLayer))pointLayers.webcams.addLayer(localCamLayer);else if(!show&&pointLayers.webcams.hasLayer(localCamLayer))pointLayers.webcams.removeLayer(localCamLayer)}
map.on('zoomend',syncLocalCamLayer);
async function getFintrafficCameraSources(){
 try{
  const data=await fetchJsonSafe('/api/fintraffic/stations',25000),features=Array.isArray(data.features)?data.features:[];
  const sources=[];
  features.forEach(feature=>{
   const props=feature.properties||{},coords=feature.geometry?.coordinates||[];
   const lon=Number(coords[0]),lat=Number(coords[1]);
   if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)return;
   // Fintraffic documents these metadata fields but their values vary by camera lifecycle.
   // Exclude only explicit unavailable/out-of-collection states; do not discard valid cameras
   // merely because the API adds a new active-state label.
   const state=String(props.state||'').toUpperCase(),collection=String(props.collectionStatus||'').toUpperCase();
   const unavailable=/NOT[_ -]?IN[_ -]?USE|NOT[_ -]?IN[_ -]?COLLECTION|OUT[_ -]?OF[_ -]?COLLECTION|REMOVED|DISABLED|INACTIVE|CLOSED|REJECTED/;
   if(unavailable.test(state)||unavailable.test(collection))return;
   const presets=Array.isArray(props.presets)?props.presets:[];
   presets.forEach((preset,index)=>{
    if(preset.inCollection===false)return;
    const presetId=String(preset.id||preset.presetId||preset.cameraId||'').trim();
    if(!/^[A-Za-z0-9_-]{4,32}$/.test(presetId))return;
    const label=preset.name||preset.direction||('Ansicht '+(index+1));
    sources.push({name:'Finnland – '+(props.name||props.roadAddress||props.road||'Straßenkamera')+' · '+label,place:'Finnland · '+(props.name||props.roadAddress||props.road||'Straßennetz'),lat,lon,url:'https://www.digitraffic.fi/en/road-traffic/',imageUrl:'https://weathercam.digitraffic.fi/'+encodeURIComponent(presetId)+'.jpg',refreshMs:600000,source:'Fintraffic / Digitraffic · öffentliches Standbild, ca. 10-Minuten-Update · CC BY 4.0',category:'still',local:true});
   });
  });
  return sources;
 }catch(error){$('citymessage').textContent='Fintraffic/Finnland ist gerade nicht erreichbar; die übrigen Kameras werden trotzdem geladen.';return [];}
}
let cameraSourceCache=[];
async function loadCityCams(){
 updateListStamp();clearMarkers(cityMarkers);clearList();
 const fintrafficSources=await getFintrafficCameraSources();
 cameraSourceCache=[...citySources,...regionalSources,...worldSources,...fintrafficSources];
 const keys=['webcams','germany','northsea','usa','harbors'];
 keys.forEach(key=>{pointLayers[key].clearLayers();loadedPointLayers.add(key);});localCamLayer.clearLayers();syncLocalCamLayer();
 const valid=cameraSourceCache.filter(c=>{
  const lat=Number(c.lat),lon=Number(c.lon);
  return Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180&&(lat!==0||lon!==0)&&(c.embedUrl||c.imageUrl||(c.category==='portal'&&(c.local===true||/Berlin/i.test([c.name,c.place].join(' ')))));
 });
 const matches={
  webcams:()=>true,
  germany:c=>/Deutschland|Germany|Berlin|Hamburg|Husum|Kiel|Büsum|Borkum|Norddeich|Langeoog|Nordstrand|St\. Peter/i.test([c.name,c.place].join(' ')),
  northsea:c=>/Nordsee|Husum|Büsum|Borkum|Norddeich|Langeoog|Nordstrand|St\. Peter|Amrum|Helgoland|Sylt|Föhr/i.test([c.name,c.place].join(' ')),
  usa:c=>/\bUSA\b|United States|\bNew York\b|\bNY\b|Watertown|Alexandria Bay|Clayton|Lake George|Albany|Thousand Islands|Adirondack|La Fargeville|California/i.test([c.name,c.place].join(' '))&&!/Schweden|Sweden|Norwegen|Norway|Deutschland|Germany|Island|Iceland|Finnland|Finland|Dänemark|Denmark|Niederlande|Netherlands|Österreich|Austria|Schweiz|Switzerland/i.test([c.name,c.place].join(' ')),
  harbors:c=>/Hafen|Harbor|Harbour|River|Dock|Marina|Port|Pier|Waterfront|Kiel|Büsum|Norddeich|Alexandria Bay|Clayton/i.test([c.name,c.place].join(' '))
 };
 const styles={webcams:['#7be0f4','#1689aa'],germany:['#a9d6ff','#2876b4'],northsea:['#6ee7d0','#0b9b8b'],usa:['#f0c76a','#b88725'],harbors:['#c6a7ff','#7653bd']};
 keys.forEach(key=>{
  valid.filter(matches[key]).forEach(c=>{
   const lat=Number(c.lat),lon=Number(c.lon),style=styles[key];
   const marker=L.circleMarker([lat,lon],{radius:key==='webcams'?5:7,color:style[0],weight:key==='webcams'?1.5:2,fillColor:style[1],fillOpacity:.94}).addTo(key==='webcams'?localCamLayer:pointLayers[key]);
   marker.bindPopup('<b>'+esc(c.name)+'</b><br>'+esc(c.place)+'<br><small>'+esc(c.source)+'</small><br><small>Die Kamera öffnet sich direkt in ATLAS LIVE.</small>');
   marker.on('click',()=>openCameraView(c));
   cityMarkers.push(marker);
  });
 });
 const container=$('autobahnList'),head=document.createElement('div');
 head.className='note';head.textContent='KAMERAS & BETREIBERLINKS · '+valid.length+' KARTENPUNKTE';
 container.appendChild(head);
 valid.forEach(c=>{
  const tag=c.category==='portal'?'Betreiberseite':c.category==='traffic'?'Verkehrskamera':c.imageUrl?'Aktuelles Standbild':'Live-Player';
  addCameraCard(container,c.name,c.place+' · '+c.source,()=>openCameraView(c),c.imageUrl||'',tag);
 });
 $('count').textContent=String(valid.length);
 $('citymessage').textContent=valid.length+' Kamera- und Betreiberpunkte mit Koordinaten geladen. Bei Fineview öffnet sich die öffentliche Betreiberseite, da kein direkter Einbettungslink bestätigt ist.';
 filterCameraCards();
 $('citymessage').textContent+=' Finnland: '+fintrafficSources.length+' aktualisierte öffentliche Standbilder.';
 setMessage('Kameradaten bereit. Schalte links einzelne Kamera-Ebenen ein; nur deren Punkte erscheinen auf der Karte.');
}


const OPEN_EYE_API='https://api.openeye.cam/v1';
// Kartenansicht: /catalog/map liefert alle Kameras im Ausschnitt (serverseitig gebuendelt unter Zoom 10)
const CAM_CATS={city:['Stadt','#4fc3f7'],traffic:['Verkehr','#ffb74d'],weather:['Wetter','#9fa8ff'],surf:['Strand & Surf','#26d7c4'],ski:['Ski & Berg','#f1f1f1'],port:['Hafen','#5c7cff'],park:['Natur & Park','#66bb6a'],wildlife:['Tiere','#c9a27e'],airport:['Flughafen','#e08cf0'],other:['Sonstige','#9e9e9e']};
const camCanvas=L.canvas({padding:.4});
let globalCamCategory='',viewportRows=[],viewportClustered=false,viewportGrid=false;
function camCatColor(cat){return (CAM_CATS[cat]||CAM_CATS.other)[1]}
function camCatLabel(cat){return (CAM_CATS[cat]||CAM_CATS.other)[0]}
let globalCamRequest=0,globalCamTimer=null;
let globalCamCatalogStats=null,globalCamStatsPromise=null;
function globalCamCoverageText(){
 if(!globalCamCatalogStats)return 'Gesamtabdeckung wird vom öffentlichen Katalog abgefragt.';
 const countries=globalCamCatalogStats.countries.toLocaleString('de-DE');
 const cams=globalCamCatalogStats.total.toLocaleString('de-DE');
 return 'Gesamtkatalog: '+cams+' Kameras aus '+countries+' Ländern. Ziel: möglichst alle rund 195 Länder; fehlende Länder sind damit noch nicht abgedeckt.';
}
async function loadGlobalCamCoverage(){
 if(globalCamStatsPromise)return globalCamStatsPromise;
 globalCamStatsPromise=(async()=>{
  try{
   const data=await fetchJsonSafe(OPEN_EYE_API+'/catalog/categories',15000);
   globalCamCatalogStats={countries:Number(data.countries)||0,total:Number(data.total)||0};
   $('globalCamCoverage').textContent=globalCamCoverageText();
  }catch(error){
   $('globalCamCoverage').textContent='Die Gesamtzahl der Länder im Webcam-Katalog konnte gerade nicht abgefragt werden.';
  }
 })();
 return globalCamStatsPromise;
}
loadGlobalCamCoverage();
function clearGlobalCamMarkers(){
 globalCamMarkers.forEach(marker=>pointLayers.webcams.removeLayer(marker));
 globalCamMarkers=[];
}
function globalCameraPlace(cam){
 return [cam.city,cam.region,cam.country].filter(Boolean).join(' · ')||'Standort laut Kamerakatalog';
}
function addGlobalCamMarker(row,cluster=false){
 const lat=Number(row.lat),lon=Number(row.lon);
 if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>85||Math.abs(lon)>180)return;
 const count=Number(row.count)||0;
 let marker;
 if(cluster&&count<=1){cluster=false;row={...row,category:Object.keys(row.categories||{})[0]||row.category};}
 if(cluster){
  const size=Math.round(Math.max(22,Math.min(46,19+Math.log10(Math.max(1,count))*6.5)));
  const label=count>=10000?Math.round(count/1000)+'k':count>=1000?(count/1000).toFixed(1).replace('.0','')+'k':String(count);
  marker=L.marker([lat,lon],{icon:L.divIcon({className:'camcluster',html:'<span>'+label+'</span>',iconSize:[size,size]})}).addTo(pointLayers.webcams);
  const cats=Object.entries(row.categories||{}).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([k,v])=>'<span style="color:'+camCatColor(k)+'">●</span> '+esc(camCatLabel(k))+': '+v).join('<br>');
  marker.bindPopup('<b>'+count.toLocaleString('de-DE')+' öffentliche Kameras in diesem Bereich</b><br><small>'+cats+'<br>Klicken oder hineinzoomen für einzelne Webcams.</small>');
  marker.on('click',()=>map.setView([lat,lon],Math.min(16,Math.max(map.getZoom()+3,8))));
 }else{
  marker=L.circleMarker([lat,lon],{renderer:camCanvas,radius:map.getZoom()>=13?8:6,color:'#0b1622',weight:1.5,fillColor:camCatColor(row.category),fillOpacity:.95}).addTo(pointLayers.webcams);
  marker.bindPopup('<b>'+esc(row.title||row.handle||'Öffentliche Webcam')+'</b><br>'+esc(globalCameraPlace(row))+'<br><small>Öffentliche Kamera · Quelle und Bild werden beim Öffnen geladen.</small>');
  marker.on('click',()=>openGlobalCamera(row));
 }
 globalCamMarkers.push(marker);
}
// v5: Nur-mit-Bild, Tag/Nacht, Favoriten, Direktlink
let camOnlyPicture=false,camDayNight='',currentCatalogCam=null,showFavCams=false;
const CAM_FAV_KEY='atlas-cam-favs-v1';
let camFavs={};try{camFavs=JSON.parse(localStorage.getItem(CAM_FAV_KEY)||'{}')||{}}catch{camFavs={}}
function saveCamFavs(){try{localStorage.setItem(CAM_FAV_KEY,JSON.stringify(camFavs))}catch{setMessage('Favoriten können in diesem Browser nicht gespeichert werden.')}}
function sunAltitude(lat,lon,date=new Date()){
 const rad=Math.PI/180,d=(date.getTime()/86400000)-10957.5;
 const g=(357.529+0.98560028*d)*rad,q=280.459+0.98564736*d;
 const L=(q+1.915*Math.sin(g)+0.020*Math.sin(2*g))*rad,e=(23.439-0.00000036*d)*rad;
 const dec=Math.asin(Math.sin(e)*Math.sin(L)),ra=Math.atan2(Math.cos(e)*Math.sin(L),Math.cos(L));
 const gmst=(18.697374558+24.06570982441908*d)%24,ha=((gmst*15+lon)*rad)-ra;
 return Math.asin(Math.sin(lat*rad)*Math.sin(dec)+Math.cos(lat*rad)*Math.cos(dec)*Math.cos(ha))/rad;
}
function dayNightOk(row){if(!camDayNight)return true;const a=sunAltitude(Number(row.lat),Number(row.lon));return camDayNight==='day'?a>-0.8:a<-6}
function hasPicture(row){const v=row.view||{},r=String(v.render||'').toLowerCase();if(['image','video','whep','hls'].includes(r))return true;if(youtubeIdFrom(v.url))return true;if(String(v.url_type||'').toLowerCase()==='image'&&v.url)return true;return !!(row.preview_url&&PREVIEW_OK(row.preview_state)&&row.preview_state!=='missing'&&String(row.preview_state||'ready')==='ready')}
async function loadPictureCams(){
 const c=map.getCenter(),b=map.getBounds();
 const radius=Math.min(50,Math.max(2,map.distance(b.getNorthEast(),b.getSouthWest())/2000));
 const rows=[];let cursor='';
 for(let page=0;page<3;page++){
  const p=new URLSearchParams({near:c.lat.toFixed(4)+','+c.lng.toFixed(4),radius_km:radius.toFixed(1),limit:'100'});if(cursor)p.set('cursor',cursor);
  const d=await fetchJsonSafe(OPEN_EYE_API+'/catalog?'+p.toString(),20000);
  (d.items||[]).forEach(x=>rows.push(x));cursor=d.next_cursor||'';if(!cursor)break;
 }
 return rows.filter(r=>Number.isFinite(Number(r.lat))&&b.contains([r.lat,r.lon])&&(!globalCamCategory||r.category===globalCamCategory)&&r.is_free!==false&&hasPicture(r));
}
// v6: Blasen + Einzelpunkte im Browser auf ein Pixelraster zusammenfassen (weniger Unruhe)
function mergeForDisplay(clusters,items){
 const z=map.getZoom();if(z>=13)return {clusters,items};
 const cell=z<=5?100:z<=8?80:z<=10?62:48,cells=new Map();
 const add=(lat,lon,count,cats,item)=>{const p=map.project([lat,lon],z),key=Math.floor(p.x/cell)+':'+Math.floor(p.y/cell);let g=cells.get(key);if(!g){g={lat:0,lon:0,count:0,categories:{},items:[]};cells.set(key,g)}g.lat+=lat*count;g.lon+=lon*count;g.count+=count;Object.entries(cats||{}).forEach(([k,v])=>g.categories[k]=(g.categories[k]||0)+v);if(item)g.items.push(item)};
 clusters.forEach(c=>add(Number(c.lat),Number(c.lon),Number(c.count)||1,c.categories,null));
 items.forEach(i=>add(Number(i.lat),Number(i.lon),1,{[i.category||'other']:1},i));
 const outC=[],outI=[];
 cells.forEach((g,k)=>{if(g.count<=3&&g.items.length===g.count){outI.push(...g.items)}else outC.push({id:'m'+k,lat:g.lat/g.count,lon:g.lon/g.count,count:g.count,categories:g.categories})});
 return {clusters:outC,items:outI};
}
async function loadGlobalCameraMap(options={}){
 const request=++globalCamRequest;
 const bounds=map.getBounds();
 const west=Math.max(-180,bounds.getWest()),east=Math.min(180,bounds.getEast());
 const south=Math.max(-85,bounds.getSouth()),north=Math.min(85,bounds.getNorth());
 const bbox=west<east?[west,south,east,north].join(','):'-180,-85,180,85';
 const zoom=Math.max(0,Math.min(19,Math.round(map.getZoom())));
 const params=new URLSearchParams({bbox:globalCamBboxLock?globalCamBboxLock.bbox:bbox,zoom:String(Math.max(zoom,globalCamBboxLock?11:0)),cluster:'auto',limit:'3000'});
 if(globalCamCategory)params.set('category',globalCamCategory);
 try{
  if(camOnlyPicture&&map.getZoom()>=10&&!globalCamBboxLock?.city){
   const rowsP=(await loadPictureCams()).filter(dayNightOk);
   if(request!==globalCamRequest)return;
   clearGlobalCamMarkers();rowsP.forEach(item=>addGlobalCamMarker(item,false));
   viewportRows=rowsP;viewportClustered=false;renderViewportList(rowsP.length);
   $('globalCamStatus').textContent=rowsP.length+' Kameras mit Bild oder Video im Ausschnitt'+(camDayNight?(camDayNight==='day'?' · gerade Tag':' · gerade Nacht'):'');
   if(!options.silent)setMessage(rowsP.length+' Kameras mit Bild oder Video.');
   return;
  }
  const data=await fetchJsonSafe(OPEN_EYE_API+'/catalog/map?'+params.toString(),25000);
  if(request!==globalCamRequest)return;
  const clusters=Array.isArray(data.clusters)?data.clusters:[],items=(Array.isArray(data.items)?data.items:[]).filter(dayNightOk);
  clearGlobalCamMarkers();
  const shown=mergeForDisplay(clusters,items);
  shown.clusters.forEach(item=>addGlobalCamMarker(item,true));
  shown.items.forEach(item=>addGlobalCamMarker(item,false));
  const total=Number(data.total)||items.length;
  viewportRows=items;viewportClustered=clusters.length>0;renderViewportList(total);
  const what=globalCamCategory?' ('+camCatLabel(globalCamCategory)+')':'';
  const hint=(camOnlyPicture&&map.getZoom()<10?' · „Nur mit Bild“ wirkt ab näherem Zoom':'')+(camDayNight&&viewportClustered?' · Tag/Nacht wirkt beim Hineinzoomen':'');
  $('globalCamStatus').textContent=total.toLocaleString('de-DE')+' Kameras'+what+' im Kartenausschnitt'+(viewportClustered?' · gebündelt, zum Aufteilen hineinzoomen':' · '+items.length.toLocaleString('de-DE')+' einzeln angezeigt')+hint;
  if(!options.silent)setMessage(total.toLocaleString('de-DE')+' öffentliche Kameras im Kartenausschnitt.');
 }catch(error){
  if(request!==globalCamRequest)return;
  $('globalCamStatus').textContent='Weltweite Live-Video-Suche fehlgeschlagen: '+error.message;
  if(!options.silent)setMessage('Die weltweite Webcam-Suche ist gerade nicht erreichbar: '+error.message);
 }
}
function renderViewportList(total){
 const box=$('viewportList');if(!box)return;
 const head=$('viewportHead');if(head)head.textContent=showFavCams?'♥ Meine Kameras · '+Object.keys(camFavs).length:'Im Kartenausschnitt · '+(Number(total)||0).toLocaleString('de-DE');
 box.innerHTML='';box.classList.toggle('grid',viewportGrid);
 if(showFavCams){const favRows=Object.values(camFavs);if(!favRows.length){const p=document.createElement('p');p.className='note';p.textContent='Noch keine Favoriten. Kamera öffnen und „☆ Merken“ drücken.';box.appendChild(p);return}
  favRows.forEach(row=>{const el=document.createElement('button');el.type='button';el.className='vp-item';el.innerHTML='<span class="vp-text"><i style="background:'+camCatColor(row.category)+'"></i><b>'+esc(row.title||'Kamera')+'</b><small>'+esc(camCatLabel(row.category))+'</small></span>';el.onclick=()=>{map.setView([row.lat,row.lon],Math.max(map.getZoom(),13));openGlobalCamera({id:row.id,title:row.title,lat:row.lat,lon:row.lon,category:row.category})};box.appendChild(el)});return}
 if(viewportClustered||!viewportRows.length){const p=document.createElement('p');p.className='note';p.textContent=viewportClustered?'Viele Kameras: auf der Karte in eine Zahlenblase klicken oder hineinzoomen, dann erscheinen sie hier einzeln.':'Keine Kameras im Ausschnitt. Karte verschieben oder Filter ändern.';box.appendChild(p);return;}
 const c=map.getCenter();
 const rows=[...viewportRows].sort((a,b)=>map.distance(c,[a.lat,a.lon])-map.distance(c,[b.lat,b.lon])).slice(0,viewportGrid?24:60);
 rows.forEach((row,i)=>{
  const el=document.createElement('button');el.type='button';el.className='vp-item';
  const dot='<i style="background:'+camCatColor(row.category)+'"></i>';
  el.innerHTML=(viewportGrid?'<span class="vp-thumb"><img alt="" loading="lazy"></span>':'')+'<span class="vp-text">'+dot+'<b>'+esc(row.title||'Öffentliche Webcam')+'</b><small>'+esc(camCatLabel(row.category))+'</small></span>';
  el.onclick=()=>{map.setView([row.lat,row.lon],Math.max(map.getZoom(),13));openGlobalCamera(row)};
  box.appendChild(el);
  if(viewportGrid){const img=el.querySelector('img');fetchJsonSafe(OPEN_EYE_API+'/catalog/'+encodeURIComponent(row.id),15000).then(d=>{if(d&&d.preview_url&&PREVIEW_OK(d.preview_state)&&!youtubeIdFrom(d.view?.url)){img.onerror=()=>el.classList.add('dead');img.src=d.preview_url}else if(d&&youtubeIdFrom(d.view?.url)){img.onerror=()=>el.classList.add('dead');img.src='https://i.ytimg.com/vi/'+youtubeIdFrom(d.view.url)+'/mqdefault.jpg'}else el.classList.add('dead')}).catch(()=>el.classList.add('dead'));}
 });
}
function globalCamVideoType(row){
 const view=row?.view||{},url=String(view.url||row?.stream_url||row?.url||'').toLowerCase();
 const type=String(view.url_type||view.mime_type||row?.mime_type||row?.content_type||'').toLowerCase();
 if(type.includes('page')||type.includes('embed')||type.includes('html'))return '';
 if(type.includes('whep')||view.whep_url||row?.whep_url)return 'whep';
 if(type.includes('mpegurl')||type==='hls'||/\.m3u8(?:[?#]|$)/.test(url))return 'hls';
 if(type.includes('mp4')||/\.mp4(?:[?#]|$)/.test(url))return 'mp4';
 if(type.includes('webm')||/\.webm(?:[?#]|$)/.test(url))return 'webm';
 if(type.includes('video')||view.render==='video'||row?.video===true||row?.live_video===true)return 'video';
 return '';
}
function isPlayableLiveVideo(row){
 if(!row||row.is_free===false)return false;
 const view=row.view||{},urlType=String(view.url_type||'').toLowerCase();
 if(urlType.includes('page')||urlType.includes('embed')||urlType.includes('html'))return false;
 const rawKind=row.feed_kind??row.kind??row.camera_kind??row.stream_kind??row.media_kind??'';
 const kind=String(rawKind).toLowerCase().replace(/[\s-]+/g,'_');
 const directType=globalCamVideoType(row);
 const live=row.live===true||row.live==='true'||row.live_video===true||view.render==='video';
 return Boolean(directType||((kind==='live_video'||row.live_video===true||row.video===true)&&live));
}
function globalCameraState(row){
 const kind=String(row?.feed_kind??row?.kind??row?.camera_kind??'').toLowerCase().replace(/[\s-]+/g,'_');
 if(isPlayableLiveVideo(row))return 'LIVE-VIDEO';
 if(row?.view?.render==='image'||row?.preview_url)return row?.live===false?'LETZTES BILD':'KAMERA-BILD (aktuell/aktualisiert)';
 if(row?.view?.render==='link'||row?.view?.url)return 'BEIM BETREIBER ÖFFNEN';
 return 'KAMERA-EINTRAG';
}
let globalCamPeer=null,globalCamWhepDeleteUrl=null,globalCamTrackTimer=null,globalCamHls=null,globalCamHlsLoader=null;
async function stopGlobalCamWhep(){
 if(globalCamTrackTimer){clearTimeout(globalCamTrackTimer);globalCamTrackTimer=null;}
 if(globalCamHls){try{globalCamHls.destroy();}catch(_){}globalCamHls=null;}
 if(globalCamPeer){globalCamPeer.getSenders().forEach(sender=>sender.track?.stop());globalCamPeer.close();globalCamPeer=null;}
 const video=$('camvideo');if(video){video.pause();video.removeAttribute('src');video.srcObject=null;video.load();video.style.display='none';}
 if(globalCamWhepDeleteUrl){const url=globalCamWhepDeleteUrl;globalCamWhepDeleteUrl=null;try{await fetch(url,{method:'DELETE',keepalive:true});}catch(_){}}
}
function loadGlobalHls(){
 if(window.Hls)return Promise.resolve(window.Hls);
 if(globalCamHlsLoader)return globalCamHlsLoader;
 globalCamHlsLoader=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/hls.js@1.5.18/dist/hls.min.js';script.async=true;
  script.onload=()=>window.Hls?resolve(window.Hls):reject(new Error('HLS-Player wurde nicht geladen.'));
  script.onerror=()=>reject(new Error('HLS-Player konnte nicht vom CDN geladen werden.'));
  document.head.appendChild(script);
 });
 return globalCamHlsLoader;
}
async function startGlobalCamDirect(url,type){
 await stopGlobalCamWhep();
 const video=$('camvideo'),frame=$('camframe'),note=$('camviewnote');
 frame.src='about:blank';frame.style.display='none';video.style.display='block';
 video.muted=true;video.playsInline=true;video.controls=true;video.srcObject=null;
 note.textContent='Verbinde den direkten Videostream …';
 const failTimer=setTimeout(()=>{video.pause();note.textContent='Stream lädt nicht oder der Anbieter blockiert die Wiedergabe.';},20000);
 try{
  if(type==='hls'){
   if(video.canPlayType('application/vnd.apple.mpegurl'))video.src=url;
   else{
    const Hls=await loadGlobalHls();
    if(!Hls.isSupported())throw new Error('HLS wird von diesem Browser nicht unterstützt.');
    globalCamHls=new Hls({enableWorker:true,lowLatencyMode:true});
    globalCamHls.loadSource(url);globalCamHls.attachMedia(video);
    await new Promise((resolve,reject)=>{
     globalCamHls.on(Hls.Events.MANIFEST_PARSED,()=>resolve());
     globalCamHls.on(Hls.Events.ERROR,(_event,data)=>{if(data?.fatal)reject(new Error('HLS-Streamfehler: '+(data.details||data.type||'unbekannt')));});
    });
   }
  }else video.src=url;
  await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(new Error('Innerhalb von 20 Sekunden kam kein abspielbares Videosignal.')),20000);
   const done=()=>{clearTimeout(timer);video.removeEventListener('playing',done);resolve();};
   video.addEventListener('playing',done,{once:true});
   video.addEventListener('error',()=>{clearTimeout(timer);reject(new Error(video.error?.message||'Browser kann diesen Videostream nicht dekodieren.'));},{once:true});
   video.play().catch(error=>{clearTimeout(timer);reject(new Error('Wiedergabe blockiert: '+error.message));});
  });
  note.textContent='Live-Video läuft · direkter Stream. Quelle: '+(url.split('/')[2]||'Kameraanbieter');
 }catch(error){await stopGlobalCamWhep();throw error;}
 finally{clearTimeout(failTimer);}
}
async function startGlobalCamWhep(streamId){
 await stopGlobalCamWhep();
 const video=$('camvideo'),frame=$('camframe'),note=$('camviewnote');
 frame.style.display='none';video.style.display='block';
 video.muted=true;video.playsInline=true;video.controls=true;video.srcObject=null;
 note.textContent='Verbinde den echten Live-Videostream …';
 const pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]});
 globalCamPeer=pc;
 pc.addTransceiver('video',{direction:'recvonly'});
 pc.addTransceiver('audio',{direction:'recvonly'});
 const videoTrackReady=new Promise((resolve,reject)=>{
  globalCamTrackTimer=setTimeout(()=>{globalCamTrackTimer=null;reject(new Error('Der Stream hat innerhalb von 18 Sekunden kein Videosignal geliefert.'));},18000);
  pc.addEventListener('track',async event=>{
   if(event.track.kind!=='video')return;
   video.srcObject=event.streams?.[0]||new MediaStream([event.track]);
   try{
    await video.play();
    if(globalCamTrackTimer){clearTimeout(globalCamTrackTimer);globalCamTrackTimer=null;}
    resolve(true);
   }catch(error){
    if(globalCamTrackTimer){clearTimeout(globalCamTrackTimer);globalCamTrackTimer=null;}
    reject(new Error('Videosignal empfangen, aber Wiedergabe blockiert: '+error.message));
   }
  });
  pc.addEventListener('connectionstatechange',()=>{
   if(pc.connectionState==='failed'){
    if(globalCamTrackTimer){clearTimeout(globalCamTrackTimer);globalCamTrackTimer=null;}
    reject(new Error('Die WebRTC-Verbindung ist fehlgeschlagen.'));
   }
  });
 });
 const offer=await pc.createOffer();
 await pc.setLocalDescription(offer);
 if(pc.iceGatheringState!=='complete')await new Promise(resolve=>{
  const timer=setTimeout(resolve,7000);
  pc.addEventListener('icegatheringstatechange',()=>{if(pc.iceGatheringState==='complete'){clearTimeout(timer);resolve();}},{once:false});
 });
 const response=await fetch(OPEN_EYE_API+'/streams/'+encodeURIComponent(streamId)+'/whep/offer',{
  method:'POST',headers:{'Content-Type':'application/sdp','Accept':'application/sdp'},body:pc.localDescription.sdp
 });
 if(response.status===402)throw new Error('Dieser Stream ist kostenpflichtig und wurde nicht gestartet.');
 if(!response.ok)throw new Error('Live-Verbindung fehlgeschlagen (HTTP '+response.status+').');
 const answer=await response.text();
 if(!answer.includes('v=0'))throw new Error('Der Anbieter hat keine gültige Video-Antwort geliefert.');
 const location=response.headers.get('Location');
 if(location)globalCamWhepDeleteUrl=new URL(location,OPEN_EYE_API).toString();
 await pc.setRemoteDescription({type:'answer',sdp:answer});
 await videoTrackReady;
 note.textContent='Live-Video läuft · Videosignal empfangen. Die Wiedergabe endet beim Schließen.';
}
function renderGlobalCameraResults(rows,query){
 const container=$('autobahnList');
 container.querySelectorAll('.global-camera-card,.global-camera-heading').forEach(node=>node.remove());
 const heading=document.createElement('div');heading.className='global-camera-heading';
 heading.textContent='WELTWEITE KAMERAS · '+rows.length+' TREFFER'+(query?' · '+query:'');
 container.appendChild(heading);
 if(!rows.length){
  const empty=document.createElement('div');empty.className='empty global-camera-card';
  empty.textContent='Keine passenden Einträge vom Kamerakatalog erhalten. Der Status zeigt, ob die API nicht erreichbar ist oder 0 Treffer liefert.';
  container.appendChild(empty);
 }
 rows.forEach(row=>{
  const view=row.view||{},image=view.render==='image'?view.url:(row.preview_url||'');
  const place=globalCameraPlace(row),category=row.category||'Webcam';
  const state=globalCameraState(row);
  addCameraCard(container,row.title||row.handle||'Öffentliche Webcam',place+' · '+category+' · '+state,()=>openGlobalCamera(row),image,'Weltweite Kamera');
  container.lastElementChild?.classList.add('global-camera-card');
 });
 $('count').textContent=String(rows.length);
 filterCameraCards();
}
function globalCameraCoordinates(row){
 const candidates=[
  [row?.lat,row?.lon],[row?.lat,row?.lng],[row?.latitude,row?.longitude],
  [row?.latitude,row?.long],[row?.latitude,row?.lng],[row?.position?.lat,row?.position?.lon],
  [row?.position?.latitude,row?.position?.longitude],[row?.location?.lat,row?.location?.lon],
  [row?.location?.latitude,row?.location?.longitude],[row?.geo?.lat,row?.geo?.lon],
  [row?.geometry?.coordinates?.[1],row?.geometry?.coordinates?.[0]],
  [row?.coordinates?.[1],row?.coordinates?.[0]],
  [row?.location?.coordinates?.[1],row?.location?.coordinates?.[0]],
  [row?.geo_point?.lat,row?.geo_point?.lon],[row?.point?.lat,row?.point?.lon]
 ];
 for(const pair of candidates){
  if(pair[0]==null||pair[1]==null||pair[0]===''||pair[1]==='')continue;
  const lat=Number(pair[0]),lon=Number(pair[1]);
  if(Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180&&(lat!==0||lon!==0))return {lat,lon};
 }
 return null;
}
function normalizeGlobalCameraRows(data){
 const rows=Array.isArray(data)?data:
  Array.isArray(data.items)?data.items:
  Array.isArray(data.results)?data.results:
  Array.isArray(data.cameras)?data.cameras:
  Array.isArray(data.webcams)?data.webcams:
  Array.isArray(data.data)?data.data:[];
 return rows.filter(row=>row&&row.id!=null&&row.is_free!==false).map(row=>{
  const coords=globalCameraCoordinates(row);
  return coords?{...row,lat:coords.lat,lon:coords.lon}:row;
 });
}
function showGlobalCameraRows(rows,label){
 renderGlobalCameraResults(rows,label);
 clearGlobalCamMarkers();
 const mapped=rows.filter(row=>Number.isFinite(Number(row.lat))&&Number.isFinite(Number(row.lon))&&Math.abs(Number(row.lat))<=85&&Math.abs(Number(row.lon))<=180);
 mapped.forEach(row=>addGlobalCamMarker(row,false));
 if(!map.hasLayer(pointLayers.webcams))pointLayers.webcams.addTo(map);
 if(mapped.length){
  const bounds=L.latLngBounds(mapped.map(row=>[Number(row.lat),Number(row.lon)]));
  if(bounds.isValid()){const cityZoom=String(label).includes('New York City')?10:(mapped.length===1?11:6);map.fitBounds(bounds.pad(.08),{maxZoom:cityZoom});}
 }
 loadedPointLayers.add('webcams');
 document.querySelector('.map-layer-toggle[data-layer="webcams"]')?.classList.add('active');
 document.querySelector('.map-layer-toggle[data-layer="webcams"]')?.setAttribute('aria-pressed','true');
 const videos=rows.filter(isPlayableLiveVideo).length,images=rows.filter(row=>row.view?.render==='image'||row.preview_url).length,links=rows.filter(row=>row.view?.render==='link').length;
 $('globalCamStatus').textContent=rows.length+' Kameras: '+videos+' Live-Video · '+images+' Bildkameras · '+links+' Betreiberseiten · '+(rows.length-mapped.length)+' ohne Kartenkoordinate.';
 if(!rows.length)setMessage('Der Katalog hat für diese Suche keine Kameras geliefert. Prüfe die API-Verbindung oder versuche einen allgemeineren Suchbegriff.');
 else setMessage(rows.length+' öffentliche Kamera-Einträge geladen.');
}
async function openGlobalCamera(row){
 if(row.is_free===false){setMessage('Diese Kamera ist nicht kostenlos verfügbar.');return;}
 await stopGlobalCamWhep();
 setMessage('Lade Kamera-Informationen …');
 try{
  let cam=row;
  if(!cam.view||!cam.view.render){
   const response=await fetchJsonSafe(OPEN_EYE_API+'/catalog/'+encodeURIComponent(row.id),18000);
   cam=response.item||response.camera||response;
  }
  currentCatalogCam={id:cam.id||row.id,title:cam.title||row.title,lat:Number(cam.lat??row.lat),lon:Number(cam.lon??row.lon),category:cam.category||row.category};updateCamTools();
  const view=cam.view||{},attribution=cam.redistribution?.attribution||{};
  const source=view.url||cam.preview_url||'';
  const title=cam.title||cam.handle||'Öffentliche Kamera';
  if(isPlayableLiveVideo(cam)){
   $('camviewtitle').textContent=title;$('camviewer').classList.add('open');
   $('camframe').src='about:blank';$('camframe').style.display='none';$('camvideo').style.display='block';
   $('camviewnote').textContent='Quelle: '+(attribution.name||cam.publisher||'Kameraanbieter')+' · starte echten Videostream …';
   try{
    const videoType=globalCamVideoType(cam);
    if(videoType==='whep'||(!view.url&&videoType==='video'))await startGlobalCamWhep(cam.id);
    else if(view.url||cam.stream_url||cam.url)await startGlobalCamDirect(view.url||cam.stream_url||cam.url,videoType);
    else await startGlobalCamWhep(cam.id);
    setMessage(title+' · Live-Video gestartet.');
   }catch(error){
    await stopGlobalCamWhep();
    $('camvideo').style.display='none';$('camframe').style.display='block';$('camframe').src='about:blank';
    $('camviewnote').textContent='Video konnte nicht abgespielt werden: '+error.message+(view.url?' · Öffne die Originalquelle im Browser, falls Einbettung blockiert wird.':'');
    setMessage(title+' · Videowiedergabe fehlgeschlagen.');
   }
   return;
  }
  if(view.url&&(['page','embed','html'].some(kind=>String(view.url_type||'').toLowerCase().includes(kind)))){
   // Betreiberseiten verbieten meist Einbettung -> frueher weisses Fenster. Jetzt: letztes Vorschaubild + Link zum Betreiber.
   const yt=youtubeIdFrom(view.url);
   if(yt){
    openCameraView({catalogId:currentCatalogCam?.id,name:title,place:globalCameraPlace(cam),url:view.url,embedUrl:'https://www.youtube-nocookie.com/embed/'+yt+'?autoplay=1&mute=1&playsinline=1',source:attribution.name||cam.publisher||'YouTube'});
    $('camviewnote').innerHTML='YouTube-Livestream. Zeigt YouTube „nicht verfügbar“, ist dieser Stream beendet: <a class="cam-source-link" href="'+esc(view.url)+'" target="_blank" rel="noopener noreferrer">aktuellen Stream beim Betreiber öffnen ↗</a>';setMessage(title+' · YouTube-Livestream gestartet.');return;
   }
   if(cam.preview_url&&PREVIEW_OK(cam.preview_state)){
    openCameraView({catalogId:currentCatalogCam?.id,name:title,place:globalCameraPlace(cam),url:view.url,imageUrl:cam.preview_url,preserveImageUrl:true,source:attribution.name||cam.publisher||'Kamerabetreiber'});
    $('camviewnote').innerHTML='Letztes Vorschaubild. Das Live-Bild zeigt nur der Betreiber: <a class="cam-source-link" href="'+esc(view.url)+'" target="_blank" rel="noopener noreferrer">Beim Betreiber öffnen ↗</a>';
    setMessage(title+' · Vorschaubild geöffnet.');return;
   }
   openCameraView({catalogId:currentCatalogCam?.id,name:title,category:'portal',url:view.url,source:attribution.name||cam.publisher||'Kamerabetreiber'});
   $('camviewnote').textContent='Diese Quelle ist eine Betreiberseite, kein direkt abspielbarer Videostream. Falls Einbettung blockiert wird, öffne die Originalseite.';
   setMessage(title+' · Betreiberseite geöffnet.');return;
  }
  if(view.render==='image'||(cam.preview_url&&PREVIEW_OK(cam.preview_state))||view.url_type==='image'){
   if(!source)throw new Error('Für diese Kamera ist gerade kein Bildlink verfügbar.');
   openCameraView({catalogId:currentCatalogCam?.id,name:title,place:globalCameraPlace(cam),url:source,imageUrl:source,preserveImageUrl:true,source:attribution.name||cam.publisher||'OpenEye'});
   $('camviewnote').textContent='Kamera-Bild / letzter verfügbarer Frame – kein bestätigter Video-Livestream. Quelle: '+(attribution.name||cam.publisher||'OpenEye');
   setMessage(title+' · Kamera-Bild geöffnet (kein Live-Video).');return;
  }
  if(view.render==='link'&&source){
   openCameraView({catalogId:currentCatalogCam?.id,name:title,category:'portal',url:source,source:attribution.name||cam.publisher||'Kamerabetreiber'});
   $('camviewnote').textContent='Diese Kamera wird auf der offiziellen Betreiberseite angezeigt.';
   setMessage(title+' · offizielle Kameraseite geöffnet.');return;
  }
  throw new Error('Der Katalog hat für diese Kamera weder einen abspielbaren Stream noch ein Bild oder eine Betreiberseite geliefert.');
 }catch(error){setMessage('Kamera konnte nicht geöffnet werden: '+error.message);}
}
async function loadGlobalCameraFeatured(){
 const button=$('globalCamFeaturedButton');button.disabled=true;
 $('globalCamStatus').textContent='Suche im öffentlichen Kamerakatalog nach Video-, Bild- und Betreiberkameras …';
 try{
  const params=new URLSearchParams({limit:'500',sort:'fresh'});
  const data=await fetchJsonSafe(OPEN_EYE_API+'/catalog?'+params.toString(),30000);
  const rows=normalizeGlobalCameraRows(data);
  showGlobalCameraRows(rows,'Aktive Live-Video-Cams');
  $('globalCamStatus').textContent=rows.length+' öffentliche Kamera-Einträge geladen. Live-Video: '+rows.filter(isPlayableLiveVideo).length+' · Bilder/Betreiberseiten: '+rows.filter(row=>!isPlayableLiveVideo(row)).length+'.';
 }catch(error){$('globalCamStatus').textContent='Live-Video-Suche fehlgeschlagen: '+error.message;}
 finally{button.disabled=false;}
}
async function loadGlobalCameraRandom(){
 const button=$('globalCamRandomButton');button.disabled=true;
 $('globalCamStatus').textContent='Suche eine zufällige öffentliche Kamera …';
 try{
  const params=new URLSearchParams({limit:'500',sort:'fresh'});
  const data=await fetchJsonSafe(OPEN_EYE_API+'/catalog?'+params.toString(),30000);
  const rows=normalizeGlobalCameraRows(data);
  if(!rows.length)throw new Error('Im aktuellen Katalogfenster wurden keine öffentlichen Kameras gefunden.');
  const videos=rows.filter(isPlayableLiveVideo),pool=videos.length?videos:rows;
  const cam=pool[Math.floor(Math.random()*pool.length)];
  await openGlobalCamera(cam);
  $('globalCamStatus').textContent='Zufällige Livecam: '+(cam.title||cam.handle||cam.id)+' · '+globalCameraPlace(cam);
 }catch(error){$('globalCamStatus').textContent='Zufallskamera gerade nicht verfügbar: '+error.message;}
 finally{button.disabled=false;}
}
async function searchGlobalCameras(){
 const input=$('globalCamQuery'),query=input.value.trim(),button=$('globalCamSearchButton');
 if(!query){$('globalCamStatus').textContent='Gib einen Ort, eine Stadt oder einen Kamerabegriff ein.';input.focus();return;}
 button.disabled=true;$('globalCamStatus').textContent='Suche weltweit nach öffentlichen Kameras …';
 try{
  const params=new URLSearchParams({q:query,limit:'100',sort:'fresh'});
  const data=await fetchJsonSafe(OPEN_EYE_API+'/catalog?'+params.toString(),25000);
  const rows=normalizeGlobalCameraRows(data);
  showGlobalCameraRows(rows,query);
 }catch(error){$('globalCamStatus').textContent='Suche fehlgeschlagen: '+error.message;}
 finally{button.disabled=false;}
}
$('globalCamSearchButton').addEventListener('click',searchGlobalCameras);
$('globalCamQuery').addEventListener('keydown',event=>{if(event.key==='Enter')searchGlobalCameras();});
$('globalCamFeaturedButton').addEventListener('click',loadGlobalCameraFeatured);
$('globalCamRandomButton').addEventListener('click',loadGlobalCameraRandom);
const GLOBAL_CITY_MATCH={
 // Einheitliche Ortsregeln für jede Stadtschaltfläche. Koordinaten begrenzen Treffer auf die jeweilige Stadt/Region.
 'New York City':{aliases:['new york city','nyc','manhattan','brooklyn','queens','the bronx','bronx','staten island'],fallback:['new york city','nyc','manhattan','brooklyn','queens','the bronx','bronx','staten island'],queries:['New York City webcams','NYC traffic cameras','Manhattan traffic cameras','Brooklyn traffic cameras','Queens traffic cameras','Bronx traffic cameras','Staten Island traffic cameras'],bbox:[40.49,40.92,-74.27,-73.68]},
 'Miami Florida':{aliases:['miami','miami beach'],fallback:['miami','miami beach'],queries:['Miami Florida webcams','Miami traffic cameras','Miami Beach webcams','Downtown Miami camera','PortMiami webcam'],bbox:[25.55,26.05,-80.55,-80.05]},
 'Orlando Florida':{aliases:['orlando'],fallback:['orlando'],queries:['Orlando Florida webcams','Orlando traffic cameras','Orlando city webcam','Lake Eola webcam','Orlando theme park webcam'],bbox:[28.30,28.70,-81.60,-81.15]},
 'Los Angeles':{aliases:['los angeles','hollywood','santa monica','venice beach'],fallback:['los angeles','hollywood','santa monica','venice beach'],queries:['Los Angeles California webcams','Los Angeles traffic cameras','Hollywood webcam','Santa Monica Pier webcam','Venice Beach webcam'],bbox:[33.65,34.35,-118.70,-117.60]},
 'San Francisco':{aliases:['san francisco','sf','golden gate'],fallback:['san francisco','golden gate'],queries:['San Francisco webcams','San Francisco traffic cameras','Golden Gate Bridge webcam','Fishermans Wharf webcam','Ocean Beach webcam'],bbox:[37.65,37.85,-122.55,-122.33]},
 'Las Vegas':{aliases:['las vegas'],fallback:['las vegas'],queries:['Las Vegas Nevada webcams','Las Vegas traffic cameras','Las Vegas Strip webcam','Fremont Street webcam'],bbox:[35.95,36.35,-115.45,-114.95]},
 'Chicago':{aliases:['chicago'],fallback:['chicago'],queries:['Chicago Illinois webcams','Chicago traffic cameras','Chicago lakefront webcam','Navy Pier webcam'],bbox:[41.60,42.10,-87.95,-87.50]},
 'Toronto':{aliases:['toronto'],fallback:['toronto'],queries:['Toronto Canada webcams','Toronto traffic cameras','CN Tower webcam','Toronto Harbour webcam'],bbox:[43.55,43.90,-79.65,-79.10]},
 'Vancouver':{aliases:['vancouver'],fallback:['vancouver'],queries:['Vancouver BC webcams','Vancouver traffic cameras','Vancouver Harbour webcam','English Bay webcam'],bbox:[49.15,49.35,-123.30,-123.00]},
 'Mexico City':{aliases:['mexico city','ciudad de mexico','cdmx'],fallback:['mexico city','ciudad de mexico','cdmx'],queries:['Mexico City webcams','Mexico City traffic cameras','Zocalo webcam','Mexico City skyline webcam'],bbox:[19.20,19.60,-99.35,-98.95]},
 'Rio de Janeiro':{aliases:['rio de janeiro','rio'],fallback:['rio de janeiro','rio'],queries:['Rio de Janeiro Brazil webcams','Rio traffic cameras','Copacabana beach webcam','Sugarloaf Mountain webcam','Ipanema beach webcam'],bbox:[-23.10,-22.70,-43.90,-43.00]},
 'London':{aliases:['london'],fallback:['london'],queries:['London UK webcams','London traffic cameras','Tower Bridge webcam','London city skyline webcam','Westminster webcam'],bbox:[51.28,51.70,-0.55,0.35]},
 'Paris':{aliases:['paris'],fallback:['paris'],queries:['Paris France webcams','Paris traffic cameras','Eiffel Tower webcam','Paris city camera','Seine Paris webcam'],bbox:[48.68,49.00,2.10,2.60]},
 'Amsterdam':{aliases:['amsterdam'],fallback:['amsterdam'],queries:['Amsterdam Netherlands webcams','Amsterdam traffic cameras','Amsterdam canals webcam','Dam Square webcam'],bbox:[52.25,52.45,4.70,5.05]},
 'Rome':{aliases:['rome','roma'],fallback:['rome','roma'],queries:['Rome Italy webcams','Rome traffic cameras','Colosseum webcam','Rome city webcam'],bbox:[41.75,42.05,12.35,12.65]},
 'Dubai':{aliases:['dubai'],fallback:['dubai'],queries:['Dubai UAE webcams','Dubai traffic cameras','Downtown Dubai webcam','Dubai Marina webcam','Palm Jumeirah webcam'],bbox:[24.90,25.35,54.90,55.55]},
 'Abu Dhabi':{aliases:['abu dhabi'],fallback:['abu dhabi'],queries:['Abu Dhabi UAE webcams','Abu Dhabi traffic cameras','Abu Dhabi Corniche webcam','Yas Island webcam'],bbox:[24.30,24.60,54.25,54.75]},
 'Shibuya Crossing Tokyo':{aliases:['tokyo','shibuya'],fallback:['tokyo','shibuya'],queries:['Tokyo Japan webcams','Tokyo traffic cameras','Shibuya Crossing webcam','Tokyo Station live camera','Tokyo city webcam'],bbox:[35.50,35.90,139.40,139.95]},
 'Osaka':{aliases:['osaka'],fallback:['osaka'],queries:['Osaka Japan webcams','Osaka traffic cameras','Dotonbori webcam','Osaka city webcam'],bbox:[34.55,34.80,135.35,135.65]},
 'Seoul':{aliases:['seoul'],fallback:['seoul'],queries:['Seoul South Korea webcams','Seoul traffic cameras','Seoul city webcam','Han River webcam'],bbox:[37.40,37.70,126.75,127.20]},
 'Shanghai China':{aliases:['shanghai'],fallback:['shanghai'],queries:['Shanghai China webcams','Shanghai traffic cameras','The Bund Shanghai webcam','Pudong skyline webcam'],bbox:[30.90,31.55,120.85,122.00]},
 'Hong Kong':{aliases:['hong kong','kowloon','hongkong'],fallback:['hong kong','kowloon','hongkong'],queries:['Hong Kong webcams','Hong Kong traffic cameras','Victoria Harbour webcam','Hong Kong skyline camera','Kowloon webcam','Hong Kong Island webcam'],bbox:[22.15,22.58,113.80,114.45]},
 'Bangkok Thailand':{aliases:['bangkok'],fallback:['bangkok'],queries:['Bangkok Thailand webcams','Bangkok traffic cameras','Bangkok city webcam','Chao Phraya river webcam'],bbox:[13.55,13.95,100.30,100.95]},
 'Singapore':{aliases:['singapore'],fallback:['singapore'],queries:['Singapore webcams','Singapore traffic cameras','Marina Bay webcam','Singapore harbour camera','Sentosa webcam'],bbox:[1.16,1.48,103.60,104.10]},
 'Sydney':{aliases:['sydney'],fallback:['sydney'],queries:['Sydney Australia webcams','Sydney traffic cameras','Sydney Harbour webcam','Bondi Beach webcam','Circular Quay webcam'],bbox:[-34.15,-33.55,150.50,151.40]},
 'Auckland':{aliases:['auckland'],fallback:['auckland'],queries:['Auckland New Zealand webcams','Auckland traffic cameras','Auckland Harbour webcam','Viaduct Harbour webcam'],bbox:[-36.98,-36.70,174.55,174.95]},
 'Cape Town':{aliases:['cape town'],fallback:['cape town'],queries:['Cape Town South Africa webcams','Cape Town traffic cameras','Table Mountain webcam','Cape Town harbour webcam'],bbox:[-34.15,-33.80,18.30,18.65]},
 'Honolulu':{aliases:['honolulu','waikiki'],fallback:['honolulu','waikiki'],queries:['Honolulu Hawaii webcams','Waikiki beach webcam','Honolulu traffic cameras','Diamond Head webcam'],bbox:[21.20,21.40,-158.00,-157.70]},
 'San Diego':{aliases:['san diego'],fallback:['san diego'],queries:['San Diego California webcams','San Diego traffic cameras','San Diego harbour webcam','La Jolla webcam'],bbox:[32.55,33.10,-117.35,-116.90]},
 'Seattle':{aliases:['seattle'],fallback:['seattle'],queries:['Seattle Washington webcams','Seattle traffic cameras','Seattle waterfront webcam','Space Needle webcam'],bbox:[47.45,47.75,-122.45,-122.20]},
 'Vancouver Island':{aliases:['vancouver island','victoria','tofino','nanaimo'],fallback:['vancouver island','victoria','tofino','nanaimo'],queries:['Vancouver Island webcams','Victoria BC webcam','Tofino surf webcam','Nanaimo harbour webcam'],bbox:[48.20,50.90,-128.50,-123.20]},
 'Barcelona':{aliases:['barcelona'],fallback:['barcelona'],queries:['Barcelona Spain webcams','Barcelona traffic cameras','Sagrada Familia webcam','Barcelona beach webcam'],bbox:[41.30,41.48,2.05,2.25]},
 'Venice':{aliases:['venice','venezia'],fallback:['venice','venezia'],queries:['Venice Italy webcams','Venice Grand Canal webcam','Piazza San Marco webcam'],bbox:[45.35,45.55,12.20,12.45]},
 'Istanbul':{aliases:['istanbul'],fallback:['istanbul'],queries:['Istanbul Turkey webcams','Istanbul traffic cameras','Bosphorus webcam','Istanbul skyline webcam'],bbox:[40.80,41.25,28.50,29.45]},
 'Reykjavik':{aliases:['reykjavik','reykjavik'],fallback:['reykjavik'],queries:['Reykjavik Iceland webcams','Reykjavik city webcam','Reykjavik harbour webcam'],bbox:[64.05,64.20,-22.10,-21.70]},
 'Bali':{aliases:['bali','denpasar','kuta','seminyak','ubud'],fallback:['bali','denpasar','kuta','seminyak','ubud'],queries:['Bali Indonesia webcams','Bali beach webcam','Kuta Bali webcam','Ubud Bali webcam'],bbox:[-8.90,-8.05,114.40,115.75]},
 'Phuket':{aliases:['phuket','patong'],fallback:['phuket','patong'],queries:['Phuket Thailand webcams','Patong beach webcam','Phuket traffic camera','Phuket harbour webcam'],bbox:[7.70,8.25,98.15,98.55]},
 'Queenstown':{aliases:['queenstown'],fallback:['queenstown'],queries:['Queenstown New Zealand webcams','Queenstown lake webcam','Remarkables ski webcam'],bbox:[-45.10,-44.90,168.50,168.80]},
 'Vail Colorado':{aliases:['vail'],fallback:['vail'],queries:['Vail Colorado webcams','Vail ski resort webcam','Vail mountain camera'],bbox:[39.55,39.75,-106.50,-106.25]}
};
function globalCityText(value){return String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();}
function filterGlobalCityRows(rows,city){
 const rule=GLOBAL_CITY_MATCH[city];
 if(!rule||!Array.isArray(rule.bbox))return [];
 const [south,north,west,east]=rule.bbox;
 return rows.filter(row=>{
  const coords=globalCameraCoordinates(row);
  if(!coords)return false;
  const {lat,lon}=coords;
  return lat>=south&&lat<=north&&lon>=west&&lon<=east;
 });
}
function getNYCCuratedCameraRows(){
 // Ausschließlich verifizierte Koordinaten innerhalb der fünf NYC-Boroughs.
 // NYC DOT-Bildendpunkte liefern aktuelle Standbilder, keine Videostreams.
 const dot=[
  ['Worth St @ Centre St','Manhattan','07b8616e-373e-4ec9-89cc-11cad7d59fcb',40.715157,-74.002130],
  ['FDR Dr @ 64 St','Manhattan','c5040f93-f4ec-4803-8370-8b931b0443e2',40.761186,-73.955676],
  ['FDR Dr @ 36 St','Manhattan','04ffc69c-92a7-4c02-aa18-2b16e7ba81f2',40.744441,-73.971242],
  ['5 Ave @ 47 St','Manhattan','03a8a2da-3ac2-45aa-a5ba-4ff7d1ecbd22',40.756725,-73.978830],
  ['Columbus Ave @ 65 St','Manhattan','04e09ed5-2d97-4e29-8438-b87748850dbb',40.772157,-73.981719],
  ['Atlantic Ave @ Pennsylvania Ave','Brooklyn','0bbea8bd-10f1-4126-b3c5-9e9432eab749',40.675787,-73.896898],
  ['Fort Hamilton Pkwy @ 60 St','Brooklyn','ddc62c2f-dab2-48e0-918e-742e62e78ec1',40.633200,-74.005700],
  ['Rogers Ave @ Montgomery St','Brooklyn','1b874f5c-e1c6-481d-bb85-8d7d92c1793b',40.665600,-73.953600],
  ['Ft Hamilton Pkwy @ McDonald Ave','Brooklyn','88895623-f6fa-4509-a927-8eae076725da',40.647697,-73.980373],
  ['Jamaica Ave @ 168 St','Queens','52399045-4691-4258-8f82-12000f5719a8',40.706371,-73.792539],
  ['Rockaway Blvd @ Lefferts Blvd','Queens','d88837a0-5f2d-4800-b4c8-57970aa929cd',40.676012,-73.818977],
  ['GCP @ LGA 94 St Exit','Queens','9fa5b0dd-e955-449e-97e1-9c53ad9c23a8',40.771466,-73.877462],
  ['Mosholu Pkwy @ Exit 12','Bronx','fb588f5e-c90e-4136-9817-ed4201267d97',40.889129,-73.888492],
  ['Pelham Shore Rd @ City Island Rd','Bronx','09afb231-ef10-470f-bf54-0f44fc2dc18f',40.864552,-73.813781],
  ['Hylan Blvd @ Arden Ave','Staten Island','0f5e11ff-0ecc-4622-a32e-bb80a6b2c1c6',40.529434,-74.161351],
  ['Central Park @ 72nd St','Manhattan','3f04a686-f97c-4187-8968-cb09265e08ff',40.770785,-73.978337],
  ['Metropolitan Ave @ Berry St','Brooklyn','40213626-3ef8-4d63-be77-e1d84ca4d19c',40.715924,-73.961926]
 ];
 const rows=dot.map(([name,borough,id,lat,lon])=>({
  id:'nycdot-'+id,title:name+' · '+borough,handle:borough+', New York City',
  city:'New York City',locality:borough,region:borough,country:'USA',
  lat,lon,category:'NYC DOT · aktuelles Standbild',live:false,is_free:true,
  publisher:'NYC Department of Transportation',
  preview_url:'https://webcams.nyctmc.org/api/cameras/'+id+'/image',
  view:{render:'image',url:'https://webcams.nyctmc.org/api/cameras/'+id+'/image',url_type:'image'}
 }));
 rows.push(
  {id:'atlas-nyc-times-square-earthcam',title:'Times Square 4K · EarthCam',handle:'Times Square, Manhattan',city:'New York City',locality:'Manhattan',region:'Manhattan',country:'USA',lat:40.7580,lon:-73.9855,category:'Live-Video · Stadtzentrum',live:true,is_free:true,publisher:'EarthCam',view:{render:'link',url:'https://www.earthcam.com/timessquare/?cam=tsrobo1',url_type:'page'}},
  {id:'atlas-nyc-brooklyn-bridge-earthcam',title:'Brooklyn Bridge · EarthCam',handle:'Brooklyn Bridge, Brooklyn',city:'New York City',locality:'Brooklyn',region:'Brooklyn',country:'USA',lat:40.7061,lon:-73.9969,category:'Live-Video · Brücke',live:true,is_free:true,publisher:'EarthCam',view:{render:'link',url:'https://www.earthcam.com/usa/newyork/brooklynbridge/',url_type:'page'}},
  {id:'atlas-nyc-statue-liberty-earthcam',title:'Statue of Liberty · EarthCam',handle:'Liberty Island, New York Harbor',city:'New York City',locality:'Manhattan',region:'Manhattan',country:'USA',lat:40.6892,lon:-74.0445,category:'Live-Video · Hafen',live:true,is_free:true,publisher:'EarthCam',view:{render:'link',url:'https://www.earthcam.com/usa/newyork/statueofliberty/?cam=liberty_str',url_type:'page'}}
 );
 return rows;
}
let globalCamBboxLock=null;
async function searchGlobalCity(city){
 const rule0=GLOBAL_CITY_MATCH[city];
 if(rule0&&Array.isArray(rule0.bbox)){
  const [s,n,w,e]=rule0.bbox;
  document.querySelectorAll('[data-global-city]').forEach(b=>b.classList.toggle('active',b.dataset.globalCity===city));
  clearGlobalCamMarkers();
  globalCamBboxLock={bbox:[w,s,e,n].join(','),city};
  if(!map.hasLayer(pointLayers.webcams))pointLayers.webcams.addTo(map);
  map.fitBounds([[s,w],[n,e]],{padding:[20,20]});
  if(window.innerWidth<=760&&typeof closeMainMenu==='function')closeMainMenu();
  await loadGlobalCameraMap();
  setMessage(city+': nur Kameras im Stadtgebiet. Karte verschieben zeigt wieder alles.');
  return;
 }
 return searchGlobalCityOld(city);
}
async function searchGlobalCityOld(city){
 const button=[...document.querySelectorAll('[data-global-city]')].find(item=>item.dataset.globalCity===city);
 $('globalCamQuery').value=city;
 if(city==='New York City'){
  // NYC-Schaltfläche darf niemals un-gefilterte Weltkatalog-Treffer übernehmen.
  const rows=getNYCCuratedCameraRows();
  showGlobalCameraRows(rows,'New York City · ausschließlich fünf Boroughs');
  $('globalCamStatus').textContent=rows.length+' NYC-Kameras geladen · Manhattan, Brooklyn, Queens, Bronx und Staten Island. '+rows.filter(row=>row.view?.render==='image').length+' NYC-DOT-Standbilder und '+rows.filter(row=>row.publisher==='EarthCam').length+' EarthCam-Liveseiten. Keine Treffer außerhalb der fünf Boroughs.';
  if(button)button.disabled=false;
  return;
 }
 const rule=GLOBAL_CITY_MATCH[city]||{queries:[city]};
 const queries=rule.queries||[city];
 $('globalCamStatus').textContent='Suche Kameras und öffentliche Webcam-Quellen für '+city+' …';
 if(button)button.disabled=true;
 try{
  const results=await Promise.allSettled(queries.map(async query=>{
   const params=new URLSearchParams({q:query,limit:'200',sort:'fresh'});
   return fetchJsonSafe(OPEN_EYE_API+'/catalog?'+params.toString(),25000);
  }));
  const collected=new Map(),failed=[];
  results.forEach((result,index)=>{
   if(result.status!=='fulfilled'){failed.push(queries[index]);return;}
   normalizeGlobalCameraRows(result.value).forEach(row=>collected.set(row.id,row));
  });
  const rows=filterGlobalCityRows([...collected.values()],city);
  showGlobalCameraRows(rows,city);
  $('globalCamStatus').textContent=rows.length+' passende Kameras für '+city+' gefunden · '+rows.filter(isPlayableLiveVideo).length+' echte Live-Videos · '+rows.filter(row=>row.view?.render==='image'||row.preview_url).length+' Bildkameras · '+rows.filter(row=>row.view?.render==='link').length+' Betreiberseiten.'+(failed.length?' Fehlgeschlagene Suchbegriffe: '+failed.join(', '):'');
 }catch(error){$('globalCamStatus').textContent='Stadtsuche für '+city+' fehlgeschlagen: '+error.message;}
 finally{if(button)button.disabled=false;}
}
const GLOBAL_CAM_CITIES=[
 'New York City','Miami Florida','Orlando Florida','Los Angeles','San Francisco','Las Vegas','Chicago',
 'Toronto','Vancouver','Mexico City','Rio de Janeiro','London','Paris','Amsterdam','Rome','Dubai',
 'Abu Dhabi','Shibuya Crossing Tokyo','Osaka','Seoul','Shanghai China','Hong Kong','Bangkok Thailand',
 'Singapore','Sydney','Auckland','Cape Town','Honolulu','San Diego','Seattle','Vancouver Island',
 'Barcelona','Venice','Istanbul','Reykjavik','Bali','Phuket','Queenstown','Vail Colorado'
];
const GLOBAL_CAM_CATEGORIES={
 wildlife:['wildlife','animals','zoo','aquarium','bird camera'],
 surf:['surf','surfing','beach webcam','ocean waves','coastal camera'],
 ski:['ski','ski resort','mountain webcam','snow camera','alpine webcam'],
 port:['port','harbor','harbour','ships','marina'],
 volcano:['volcano','volcanic','volcano webcam','lava','crater camera']
};
async function searchGlobalQueryBatch(queries,label,button){
 const collected=new Map(),failed=[];
 button.disabled=true;
 $('globalCamStatus').textContent='Durchsuche '+queries.length+' Suchbegriffe für '+label+' …';
 try{
  for(let i=0;i<queries.length;i+=4){
   const batch=queries.slice(i,i+4);
   const results=await Promise.allSettled(batch.map(async query=>{
    const params=new URLSearchParams({q:query,limit:'100',sort:'fresh'});
    return {query,data:await fetchJsonSafe(OPEN_EYE_API+'/catalog?'+params.toString(),25000)};
   }));
   results.forEach((result,index)=>{
    if(result.status!=='fulfilled'){failed.push(batch[index]);return;}
    normalizeGlobalCameraRows(result.value.data).forEach(row=>collected.set(row.id,row));
   });
   $('globalCamStatus').textContent=(Math.min(i+4,queries.length))+'/'+queries.length+' Suchabfragen geprüft · '+collected.size+' unterschiedliche Kameras gefunden …';
  }
  const rows=[...collected.values()];
  showGlobalCameraRows(rows,label);
  $('globalCamStatus').textContent=rows.length+' unterschiedliche öffentliche Kameras aus '+queries.length+' Suchabfragen · '+rows.filter(isPlayableLiveVideo).length+' echte Live-Videos · '+rows.filter(row=>row.view?.render==='image'||row.preview_url).length+' Bildkameras · '+rows.filter(row=>row.view?.render==='link').length+' Betreiberseiten.'+(failed.length?' Fehlgeschlagene Abfragen: '+failed.join(', '):'');
 }catch(error){$('globalCamStatus').textContent='Suche fehlgeschlagen: '+error.message;}
 finally{button.disabled=false;}
}
async function searchGlobalWorldCities(){
 const queries=[...new Set(GLOBAL_CAM_CITIES)];
 await searchGlobalQueryBatch(queries,'Weltstädte weltweit',$('globalCamCitiesButton'));
}
async function searchGlobalCategory(category,button){
 const terms=GLOBAL_CAM_CATEGORIES[category];
 if(!terms)return;
 const queries=[...new Set(terms)];
 await searchGlobalQueryBatch(queries,'Kategorie: '+category,button);
}
$('globalCamCitiesButton').addEventListener('click',searchGlobalWorldCities);
document.querySelectorAll('[data-global-city]').forEach(button=>button.addEventListener('click',()=>searchGlobalCity(button.dataset.globalCity)));
const CAT_BUTTON_MAP={wildlife:'wildlife',surf:'surf',ski:'ski',port:'port'};
document.querySelectorAll('[data-global-category]').forEach(button=>button.addEventListener('click',()=>{const k=CAT_BUTTON_MAP[button.dataset.globalCategory];const f=k&&document.querySelector('#mapFilter button[data-cat="'+k+'"]');if(f){f.click();setMessage(camCatLabel(k)+': Kamerapunkte auf der Karte gefiltert.');}else searchGlobalCategory(button.dataset.globalCategory,button)}));

map.on('dragstart',()=>{if(globalCamBboxLock){globalCamBboxLock=null;document.querySelectorAll('[data-global-city].active').forEach(b=>b.classList.remove('active'))}});
map.on('moveend',()=>{
 if(!map.hasLayer(pointLayers.webcams))return;
 if(globalCamTimer)clearTimeout(globalCamTimer);
 globalCamTimer=setTimeout(()=>loadGlobalCameraMap({silent:true}),450);
});

window.addEventListener('atlas-open-camera',e=>openCameraView(e.detail));

function loadFlights(){
 updateListStamp();clearMarkers(flightMarkers);clearList();
 const container=$('autobahnList'),head=document.createElement('div');
 head.className='note';head.style.cssText='margin:10px 0 6px;color:#7be0f4;font-weight:700';
 head.textContent='FLUGHÄFEN · OFFIZIELLE FLUGTAFELN';container.appendChild(head);
 $('count').textContent=String(flightSources.length);
 flightSources.forEach(a=>{
  const marker=L.circleMarker([a.lat,a.lon],{radius:8,color:'#b5a2ff',weight:2,fillColor:'#7157c8',fillOpacity:.9}).addTo(pointLayers.airports);
  marker.bindPopup('<b>'+esc(a.name)+'</b><br>'+esc(a.place)+'<br><small>'+esc(a.source)+'</small><br><a href="'+esc(a.url)+'" target="_blank" rel="noopener">Ankünfte und Abflüge öffnen ↗</a><p style="font-size:10px;color:#9aacc2">Hier werden Flugnummern und Status auf der offiziellen Flughafenseite angezeigt. Keine Live-Verfolgung einzelner Personen.</p>');
  flightMarkers.push(marker);
  addCameraCard(container,a.name,a.place+' · Flugstatus',()=>{map.setView([a.lat,a.lon],Math.max(map.getZoom(),8));marker.openPopup()},'','Offizielle Flugtafel');
 });
 filterCameraCards();loadedPointLayers.add('airports');
 loadedPointLayers.add('airports');$('flightmessage').textContent='Zwei Flughafen-Standorte mit Kartenpunkten geladen: BER und Albany.';
 setMessage('Flughäfen angezeigt. Öffne einen Eintrag für die offizielle Ankunfts- und Abflugtafel.');
}

const discoveryPlaces={
 sights:[
  ['Brandenburger Tor','Berlin, Deutschland',52.5163,13.3777,'Historisches Wahrzeichen am Pariser Platz.'],
  ['Kölner Dom','Köln, Deutschland',50.9413,6.9583,'Gotische Kathedrale und UNESCO-Welterbe.'],
  ['Schloss Neuschwanstein','Schwangau, Deutschland',47.5576,10.7498,'Berühmtes Schloss in den Bayerischen Alpen.'],
  ['Eiffelturm','Paris, Frankreich',48.8584,2.2945,'Wahrzeichen von Paris am Seineufer.'],
  ['Kolosseum','Rom, Italien',41.8902,12.4922,'Antikes Amphitheater im Zentrum Roms.'],
  ['Akropolis','Athen, Griechenland',37.9715,23.7257,'Antike Tempelanlage über Athen.'],
  ['Pyramiden von Gizeh','Gizeh, Ägypten',29.9792,31.1342,'Monumentale Pyramiden am Rand von Kairo.'],
  ['Taj Mahal','Agra, Indien',27.1751,78.0421,'Mausoleum aus weißem Marmor.'],
  ['Petra','Wadi Musa, Jordanien',30.3285,35.4444,'Historische Felsenstadt.'],
  ['Machu Picchu','Cusco, Peru',-13.1631,-72.5450,'Inka-Stadt hoch in den Anden.'],
  ['Freiheitsstatue','New York, USA',40.6892,-74.0445,'Monument auf Liberty Island.'],
  ['Golden Gate Bridge','San Francisco, USA',37.8199,-122.4783,'Bekannte Hängebrücke über der Golden Gate Strait.'],
  ['Chinesische Mauer','Mutianyu, China',40.4319,116.5704,'Berühmter Abschnitt der Großen Mauer.'],
  ['Angkor Wat','Siem Reap, Kambodscha',13.4125,103.8670,'Große Tempelanlage nahe Siem Reap.'],
  ['Opernhaus Sydney','Sydney, Australien',-33.8568,151.2153,' ikonisches Opernhaus am Hafen.'],
  ['Christusstatue','Rio de Janeiro, Brasilien',-22.9519,-43.2105,'Aussichtspunkt auf dem Corcovado.']
 ],
 nature:[
  ['Mount Everest','Nepal / China',27.9881,86.9250,'Höchster Berg der Erde.'],
  ['Matterhorn','Schweiz / Italien',45.9763,7.6586,'Markanter Gipfel der Alpen.'],
  ['Zugspitze','Bayern, Deutschland',47.4211,10.9853,'Höchster Berg Deutschlands.'],
  ['Kilimandscharo','Tansania',-3.0674,37.3556,'Hoher freistehender Vulkanberg Afrikas.'],
  ['Mount Fuji','Honshu, Japan',35.3606,138.7274,'Vulkan und bekanntes Wahrzeichen Japans.'],
  ['Ätna','Sizilien, Italien',37.7510,14.9934,'Aktiver Vulkan auf Sizilien.'],
  ['Stromboli','Äolische Inseln, Italien',38.7890,15.2130,'Aktiver Inselvulkan.'],
  ['Vesuv','Neapel, Italien',40.8214,14.4265,'Vulkan am Golf von Neapel.'],
  ['Hekla','Island',63.9833,-19.7000,'Bekannter Vulkan im Süden Islands.'],
  ['Eyjafjallajökull','Island',63.6333,-19.6167,'Vulkan unter einem Gletscher.'],
  ['Reykjanes','Island',63.8950,-22.2500,'Vulkanische Halbinsel mit geothermalen Gebieten.'],
  ['Yellowstone','Wyoming, USA',44.4280,-110.5885,'Nationalpark mit Geysiren und heißen Quellen.'],
  ['Grand Canyon','Arizona, USA',36.1069,-112.1129,'Riesige Schlucht des Colorado River.'],
  ['Niagarafälle','Kanada / USA',43.0799,-79.0747,'Berühmte große Wasserfälle.'],
  ['Iguazú-Wasserfälle','Argentinien / Brasilien',-25.6953,-54.4367,'Weitläufiges Wasserfallsystem im Regenwald.'],
  ['Uluru','Northern Territory, Australien',-25.3444,131.0369,'Großer Sandsteinmonolith im Outback.'],
  ['Salar de Uyuni','Bolivien',-20.1338,-67.4891,'Riesige Salzfläche im Altiplano.'],
  ['Geirangerfjord','Norwegen',62.1015,7.0940,'Spektakulärer Fjord mit steilen Berghängen.'],
  ['Dolomiten','Südtirol, Italien',46.4102,11.8440,'Markante Felsgipfel der Alpen.'],
  ['Aoraki / Mount Cook','Neuseeland',-43.5950,170.1410,'Höchster Berg Neuseelands.']
 ]
};
let placePhotoQueue=Promise.resolve();
const placePhotoCache=new Map();
async function findPlacePhoto(name){
 const key=String(name||'').trim();if(!key)return null;
 if(placePhotoCache.has(key))return placePhotoCache.get(key);
 const task=placePhotoQueue.then(async()=>{
  try{
   const q=encodeURIComponent(key);
   const url='https://de.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch='+q+'&gsrlimit=1&prop=pageimages|extracts&piprop=thumbnail&pithumbsize=720&exintro=1&explaintext=1&format=json&origin=*';
   const response=await fetch(url,{headers:{accept:'application/json'}});
   if(!response.ok)throw new Error('Bildsuche HTTP '+response.status);
   const data=await response.json(),pages=Object.values(data.query?.pages||{}),page=pages[0];
   return page?.thumbnail?.source?{image:page.thumbnail.source,caption:page.title||key,extract:page.extract||''}:null;
  }catch(error){return null;}
 });
 placePhotoCache.set(key,task);
 placePhotoQueue=task.then(()=>undefined,()=>undefined);
 return task;
}
function nearbyCameraForPlace(lat,lon){
 const all=[...(cameraSourceCache||[]),...(typeof citySources!=='undefined'?citySources:[]),...(typeof regionalSources!=='undefined'?regionalSources:[]),...(typeof worldSources!=='undefined'?worldSources:[])];
 let best=null,bestKm=Infinity;
 all.forEach(c=>{const a=Number(c.lat),b=Number(c.lon);if(!Number.isFinite(a)||!Number.isFinite(b)||!(c.imageUrl||c.embedUrl))return;const rad=x=>x*Math.PI/180,dl=rad(a-lat),dn=rad(b-lon),h=Math.sin(dl/2)**2+Math.cos(rad(lat))*Math.cos(rad(a))*Math.sin(dn/2)**2,km=6371*2*Math.atan2(Math.sqrt(h),Math.sqrt(1-h));if(km<bestKm){bestKm=km;best=c;}});
 return best&&bestKm<=25?{camera:best,distance:Math.round(bestKm)}:null;
}
function loadDiscoveryLayer(key){
 const group=pointLayers[key],places=discoveryPlaces[key]||[],container=$('autobahnList');
 group.clearLayers();clearList();
 const title=key==='sights'?'SEHENSWÜRDIGKEITEN':'NATURWUNDER · BERGE · VULKANE';
 const head=document.createElement('div');head.className='note';head.style.cssText='margin:10px 0 8px;color:#7be0f4;font-weight:700';head.textContent=title+' · '+places.length+' ORTE · FOTOS & KAMERAS';container.appendChild(head);
 places.forEach((p,i)=>{
  const [name,place,lat,lon,description]=p;
  const color=key==='sights'?['#f0c76a','#9c6a1d']:['#ff947d','#b94d35'];
  const marker=L.circleMarker([lat,lon],{radius:8,color:color[0],weight:2,fillColor:color[1],fillOpacity:.95}).addTo(group);
  const card=document.createElement('article');card.className='radio-card';
  const heading=document.createElement('strong');heading.textContent=name;
  const detail=document.createElement('span');detail.textContent=place+' · '+description;
  const photo=document.createElement('img');photo.alt='Foto von '+name;photo.loading='lazy';photo.style.cssText='display:none;width:100%;max-height:190px;object-fit:cover;border-radius:9px;margin:8px 0';
  const photoNote=document.createElement('small');photoNote.textContent='Suche ein passendes Foto …';photoNote.style.cssText='display:block;color:#91a8c0;font-size:10px;margin:5px 0';
  const cameraInfo=nearbyCameraForPlace(lat,lon);
  const cameraLink=document.createElement('a');cameraLink.target='_blank';cameraLink.rel='noopener noreferrer';cameraLink.style.cssText='display:none;color:#8de4ff;font-size:11px;margin:5px 0';
  if(cameraInfo){cameraLink.href=cameraInfo.camera.url||cameraInfo.camera.embedUrl||cameraInfo.camera.imageUrl;cameraLink.textContent='📷 Kamera in der Nähe: '+cameraInfo.camera.name+' ('+cameraInfo.distance+' km)';}
  const focus=document.createElement('button');focus.type='button';focus.textContent='Auf Karte zeigen';focus.onclick=()=>{map.setView([lat,lon],Math.max(map.getZoom(),7));marker.openPopup();};
  card.append(heading,detail,photo,photoNote);if(cameraInfo)card.appendChild(cameraLink);card.appendChild(focus);container.appendChild(card);
  marker.bindPopup('<b>'+esc(name)+'</b><br>'+esc(place)+'<br><small>'+esc(description)+'</small>');
  if(cameraInfo){
   const c=cameraInfo.camera,camHtml=c.imageUrl?'<br><img loading="lazy" class="popupimg" src="'+esc(c.imageUrl)+'" alt="Kamerabild in der Nähe">':'';
   marker.setPopupContent('<b>'+esc(name)+'</b><br>'+esc(place)+'<br><small>'+esc(description)+'</small>'+camHtml+'<br><small>📷 Kamera: '+esc(c.name)+' · '+cameraInfo.distance+' km entfernt</small><br><a href="'+esc(c.url||c.embedUrl||c.imageUrl)+'" target="_blank" rel="noopener">Kamera öffnen ↗</a>');
   cameraLink.style.display='inline-block';
  }else marker.setPopupContent('<b>'+esc(name)+'</b><br>'+esc(place)+'<br><small>'+esc(description)+'</small><br><small>Kein verifizierter Kamera-Standort in unmittelbarer Nähe gefunden.</small>');
  findPlacePhoto(name).then(result=>{
   if(!result){photoNote.textContent='Kein passendes Foto über Wikipedia gefunden.';return;}
   photo.src=result.image;photo.style.display='block';photoNote.textContent='Foto: Wikipedia · '+result.caption;
   marker.setPopupContent('<b>'+esc(name)+'</b><br>'+esc(place)+'<br><img loading="lazy" class="popupimg" src="'+esc(result.image)+'" alt="'+esc(name)+'"><br><small>'+esc(description)+'</small>'+(cameraInfo?'<br><small>📷 Kamera: '+esc(cameraInfo.camera.name)+' · '+cameraInfo.distance+' km entfernt</small><br><a href="'+esc(cameraInfo.camera.url||cameraInfo.camera.embedUrl||cameraInfo.camera.imageUrl)+'" target="_blank" rel="noopener">Kamera öffnen ↗</a>':'<br><small>Kein verifizierter Kamera-Standort in unmittelbarer Nähe gefunden.</small>'));
  });
 });
 $('count').textContent=String(places.length);$('citymessage').textContent=places.length+' Orte geladen. Fotos werden aus Wikipedia ergänzt; nahe vorhandene Kameras werden zusätzlich verlinkt.';
 loadedPointLayers.add(key);filterCameraCards();
 setMessage(places.length+' '+(key==='sights'?'Sehenswürdigkeiten':'Naturziele')+' geladen. Fotos werden nachgeladen; falls eine passende Kamera vorhanden ist, wird sie angezeigt.');
}

async function setMapLayerVisible(key,forceVisible=null){
 const group=pointLayers[key],button=document.querySelector('.map-layer-toggle[data-layer="'+key+'"]');
 if(!group)return;
 const visible=forceVisible===null?!map.hasLayer(group):forceVisible;
 if(!visible){
  if(map.hasLayer(group))map.removeLayer(group);
  button?.classList.remove('active');button?.setAttribute('aria-pressed','false');
  setMessage('Kartenebene ausgeblendet: '+key+'.');return;
 }
 if(button)button.disabled=true;
 try{
  if(!loadedPointLayers.has(key)){
   if(['webcams','germany','northsea','usa','harbors'].includes(key))await loadCityCams();
   else if(key==='radio')await searchRadio({showMap:false,openOverlay:false});
   else if(key==='autobahn')await loadAutobahn();
   else if(key==='airports')loadFlights();
   else if(key==='windy')await loadWindyCams();
   else if(key==='space')await loadSpaceTracker();
   else if(key==='sights'||key==='nature')loadDiscoveryLayer(key);
  }
  if(key!=='webcams'&&(!loadedPointLayers.has(key)||!group.getLayers().length)){
   button?.classList.remove('active');button?.setAttribute('aria-pressed','false');
   setMessage(key==='windy'?'Für Windy-Punkte wird ein gültiger persönlicher API-Key benötigt.':'Für diese Ebene sind gerade keine direkt georeferenzierten Punkte verfügbar.');
   return;
  }
  group.addTo(map);button?.classList.add('active');button?.setAttribute('aria-pressed','true');if(key==='webcams')await loadGlobalCameraMap();
  const locations=group.getLayers().map(layer=>layer.getLatLng?.()).filter(Boolean);
  if(key!=='webcams'&&locations.length>1)map.fitBounds(L.latLngBounds(locations).pad(.08),{maxZoom:key==='radio'?5:10});
  else if(locations.length===1)map.setView(locations[0],Math.max(map.getZoom(),8));
  setMessage(locations.length+' Kartenpunkte eingeblendet: '+key+'. Du kannst weitere Ebenen dazuschalten.');
 }catch(error){setMessage('Ebene konnte nicht geladen werden: '+error.message);}
 finally{if(button)button.disabled=false;}
}
document.querySelectorAll('.map-layer-toggle').forEach(button=>{
 button.addEventListener('click',()=>setMapLayerVisible(button.dataset.layer));
});

let issMarker=null,issLatest=null,issRefreshTimer=null,issTrail=[];
async function loadSpaceTracker(){
 const status=$('issStatus');
 try{
  const r=await fetch('https://api.wheretheiss.at/v1/satellites/25544',{headers:{accept:'application/json'},cache:'no-store'});
  if(!r.ok)throw new Error('HTTP '+r.status);
  const d=await r.json();
  const lat=Number(d.latitude),lon=Number(d.longitude),alt=Number(d.altitude),vel=Number(d.velocity);
  if(!Number.isFinite(lat)||!Number.isFinite(lon)||!Number.isFinite(alt)||!Number.isFinite(vel))throw new Error('Ungültige Positionsdaten');
  issLatest={lat,lon,alt,vel,timestamp:Number(d.timestamp)||Date.now()/1000};
  $('issAltitude').textContent=Math.round(alt)+' km';
  $('issVelocity').textContent=Math.round(vel).toLocaleString('de-DE')+' km/h';
  $('issCoords').textContent=lat.toFixed(1)+'° / '+lon.toFixed(1)+'°';
  status.textContent='● Positionsdaten aktuell · '+new Date(issLatest.timestamp*1000).toLocaleTimeString('de-DE')+' · Quelle: Where the ISS at?';
  if(!issMarker){
   issMarker=L.circleMarker([lat,lon],{radius:10,color:'#a6edff',weight:3,fillColor:'#168bc2',fillOpacity:1}).bindPopup('<b>🛰️ Internationale Raumstation (ISS)</b><br>Aktuelle Position laut Bahndaten').addTo(pointLayers.space);
  }else issMarker.setLatLng([lat,lon]);
  issMarker.setPopupContent('<b>🛰️ Internationale Raumstation (ISS)</b><br>Höhe: '+Math.round(alt)+' km<br>Geschwindigkeit: '+Math.round(vel).toLocaleString('de-DE')+' km/h<br>Position: '+lat.toFixed(3)+'°, '+lon.toFixed(3)+'°');
  if(!issRefreshTimer)issRefreshTimer=setInterval(()=>{if(map.hasLayer(pointLayers.space))loadSpaceTracker()},10000);
  loadedPointLayers.add('space');
 }catch(e){status.textContent='ISS-Positionsdienst gerade nicht erreichbar: '+e.message+'. Bitte später erneut versuchen.';throw e;}
}
$('openSpace').onclick=()=>{closeMainMenu();$('spaceOverlay').classList.add('open');loadSpaceTracker().catch(()=>{});if(!$('spaceImageResults').childElementCount)searchSpaceImages();};
$('closeSpace').onclick=()=>{$('spaceOverlay').classList.remove('open')};
$('spaceOverlay').addEventListener('click',e=>{if(e.target===$('spaceOverlay'))$('closeSpace').click()});
$('focusISS').onclick=()=>{if(issLatest){map.setView([issLatest.lat,issLatest.lon],4);if(!map.hasLayer(pointLayers.space))pointLayers.space.addTo(map);const b=document.querySelector('.map-layer-toggle[data-layer="space"]');b?.classList.add('active');b?.setAttribute('aria-pressed','true');setMessage('ISS-Position auf der Karte angezeigt. Die Position wird alle 10 Sekunden aktualisiert.')}else loadSpaceTracker().then(()=>$('focusISS').click()).catch(()=>{})};
async function searchSpaceImages(){
 const q=$('spaceImageQuery').value.trim()||'NASA space';
 const box=$('spaceImageResults'),status=$('spaceImageStatus'),button=$('spaceImageSearch');
 button.disabled=true;status.textContent='Suche im NASA-Bildarchiv …';box.innerHTML='';
 try{
  const url='https://images-api.nasa.gov/search?q='+encodeURIComponent(q)+'&media_type=image&page_size=12';
  const r=await fetch(url,{headers:{accept:'application/json'}});
  if(!r.ok)throw new Error('HTTP '+r.status);
  const data=await r.json(),items=(data.collection?.items||[]).filter(x=>x.links?.some(l=>l.render==='image')&&x.data?.[0]);
  items.slice(0,12).forEach(item=>{
   const d=item.data[0],img=item.links.find(l=>l.render==='image'),card=document.createElement('article');
   card.className='space-image-card';
   const image=document.createElement('img');image.loading='lazy';image.src=img.href;image.alt=d.title||'NASA space image';
   const title=document.createElement('strong');title.textContent=d.title||'NASA-Aufnahme';
   const link=document.createElement('a');link.href=item.href||'https://images.nasa.gov/';link.target='_blank';link.rel='noopener';link.textContent='Details ↗';link.className='space-link';
   card.append(image,title,link);box.appendChild(card);
  });
  status.textContent=items.length+' passende NASA-Bildtreffer geladen. Bilder können Archivaufnahmen sein, nicht live.';
  if(!items.length)status.textContent='Keine Bilder gefunden. Versuche einen anderen Suchbegriff.';
 }catch(e){status.textContent='NASA-Bildarchiv gerade nicht erreichbar: '+e.message;}
 finally{button.disabled=false;}
}
$('spaceImageSearch').onclick=searchSpaceImages;
$('spaceImageQuery').addEventListener('keydown',e=>{if(e.key==='Enter')searchSpaceImages()});

function openFlightRadar(){
 const url='https://globe.adsbexchange.com/?lat=44.18&lon=-75.93&zoom=8';
 openCameraView({name:'Live-Flugradar · Thousand Islands',place:'La Fargeville / Watertown / Thousand Islands',url,embedUrl:url,source:'ADS-B Exchange · öffentliche ADS-B-Livekarte'});
 setMessage('Live-Flugradar wird im ATLAS-LIVE-Player geöffnet. Sichtbare Flugzeuge hängen von empfangenen ADS-B-Signalen in der Region ab.');
}



function selectRadioStation(station,autoPlay=false){
 $('radioAudio').src=station.stream;$('radioNow').textContent=station.name;
 $('radioMeta').textContent=[station.country,station.language,station.codec].filter(Boolean).join(' · ')||'Öffentlicher Radiosender';
 $('radioOverlay').classList.add('open');
 if(autoPlay)$('radioAudio').play().then(()=>{if(station.stationuuid)fetch('/api/radio/click/'+encodeURIComponent(station.stationuuid)).catch(()=>{});}).catch(()=>{$('radioMessage').textContent='Der Sender ist ausgewählt. Drücke Play im Audioplayer, falls er nicht automatisch startet.';});
}
async function searchRadio(options={}){
 const showMap=options.showMap===true,openOverlay=options.openOverlay===true;
 const button=$('radioSearch'),params=new URLSearchParams();
 const name=$('radioName').value.trim(),country=$('radioCountry').value.trim(),tag=$('radioTag').value.trim();
 if(name)params.set('name',name);if(country)params.set('country',country);if(tag)params.set('tag',tag);
 params.set('limit','200');
 button.disabled=true;$('radioMessage').textContent='Lade Radiosender und ihre Standorte …';$('radioResults').innerHTML='';
 const wasVisible=map.hasLayer(pointLayers.radio);
 clearMarkers(radioMarkers);pointLayers.radio.clearLayers();
 try{
  const data=await fetchJsonSafe('/api/radio/stations?'+params.toString(),30000);
  const stations=Array.isArray(data.stations)?data.stations:[];
  if(!stations.length){$('radioMessage').textContent='Keine passenden, als online markierten HTTPS-Sender gefunden. Probiere ein anderes Land oder Genre.';return;}
  let mapped=0,unmapped=0;
  stations.forEach(station=>{
   const card=document.createElement('article');card.className='radio-card';
   const title=document.createElement('strong');title.textContent=station.name;
   const details=document.createElement('span');details.textContent=[station.country,station.language,station.tags,station.codec,station.bitrate?station.bitrate+' kbit/s':''].filter(Boolean).join(' · ');
   const play=document.createElement('button');play.type='button';play.textContent='▶ Anhören';play.onclick=()=>selectRadioStation(station,true);
   card.append(title,details,play);$('radioResults').appendChild(card);
   const lat=Number(station.geo_lat),lon=Number(station.geo_long);
   if(Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180&&(lat!==0||lon!==0)){
    const marker=L.circleMarker([lat,lon],{radius:6,color:'#f0c76a',weight:2,fillColor:'#b88725',fillOpacity:.95}).addTo(pointLayers.radio);
    marker.bindPopup('<b>'+esc(station.name)+'</b><br>'+esc(station.country||'Land unbekannt')+'<br><small>Radiosender · anklicken zum Anhören</small>');
    marker.on('click',()=>selectRadioStation(station,true));
    radioMarkers.push(marker);mapped++;
   }else unmapped++;
  });
  loadedPointLayers.add('radio');
  if(showMap||wasVisible)pointLayers.radio.addTo(map);
  if(openOverlay)$('radioOverlay').classList.add('open');
  $('radioMessage').textContent=stations.length+' Sender geladen · '+mapped+' mit echten Koordinaten auf der Karte'+(unmapped?' · '+unmapped+' ohne Standortangabe':'')+'.';
  if((showMap||wasVisible)&&mapped)map.fitBounds(L.latLngBounds(radioMarkers.map(m=>m.getLatLng())).pad(.08),{maxZoom:5});
  if(showMap)setMessage(mapped+' Radiosender-Standorte auf der Karte eingeblendet. Klicke einen Punkt zum Anhören.');
 }catch(e){$('radioMessage').textContent='Radiosender konnten nicht geladen werden: '+e.message;}
 finally{button.disabled=false;}
}

$('openRadio').onclick=()=>{closeMainMenu();$('radioOverlay').classList.add('open');if(!$('radioResults').childElementCount)searchRadio({showMap:false,openOverlay:false});};
$('closeRadio').onclick=()=>{$('radioOverlay').classList.remove('open');$('radioAudio').pause();$('radioAudio').removeAttribute('src');$('radioAudio').load();};
$('radioOverlay').addEventListener('click',e=>{if(e.target===$('radioOverlay'))$('closeRadio').click()});
$('radioSearch').onclick=()=>searchRadio({showMap:false,openOverlay:false});
$('radioName').addEventListener('keydown',e=>{if(e.key==='Enter')searchRadio()});
$('radioCountry').addEventListener('keydown',e=>{if(e.key==='Enter')searchRadio()});
$('radioTag').addEventListener('keydown',e=>{if(e.key==='Enter')searchRadio()});

function showAutobahnFallback(reason){
 const container=$('autobahnList');container.innerHTML='';
 const head=document.createElement('div');head.className='note';head.style.cssText='margin:10px 0 8px;color:#ffb020;font-weight:700';head.textContent='AUTOBAHN · ÖFFENTLICHE KAMERA-QUELLEN';container.appendChild(head);
 const note=document.createElement('div');note.className='note';note.textContent='Die Autobahn-Schnittstelle liefert gerade keine direkt einbettbaren Kamerabilder. Deshalb werden keine externen Verzeichnis-Links als Kamera-Punkte ausgegeben.';container.appendChild(note);$('count').textContent='0';loadedPointLayers.add('autobahn');abSetMessage(reason+' Es sind derzeit keine echten Autobahn-Kamerapunkte verfügbar.');
}
async function loadAutobahn(){
 const button=document.querySelector('[data-layer="autobahn"]');if(button)button.disabled=true;clearMarkers(abMarkers);clearList();abSetMessage('Prüfe die offiziellen Autobahn-Kameradaten …');
 try{
  const data=await fetchJsonSafe('/api/autobahn/webcams',35000),raw=Array.isArray(data.webcam)?data.webcam:[];
  const found=raw.map(c=>{
   let lat=Number(val(c,'coordinate.lat','lat','latitude')),lon=Number(val(c,'coordinate.long','coordinate.lon','lon','long','longitude'));
   if((!Number.isFinite(lat)||!Number.isFinite(lon))&&typeof c.point==='string'){
    const pair=c.point.split(',').map(Number);
    if(pair.length===2&&pair.every(Number.isFinite)){lon=pair[0];lat=pair[1];}
   }
   return {...c,_lat:lat,_lon:lon,_road:val(c,'roadId','road','road_id')||(String(val(c,'title','description')||'').match(/\bA\d+[a-z]?\b/i)||['Deutschland'])[0],_name:val(c,'title','description','subtitle','identifier')||'Autobahn-Kamera',_image:val(c,'imageurl','imageUrl','image','img','picture'),_url:val(c,'linkurl','url','link','href','detailsUrl')};
  }).filter(c=>Number.isFinite(c._lat)&&Number.isFinite(c._lon)&&Math.abs(c._lat)<=90&&Math.abs(c._lon)<=180&&String(c.isBlocked).toLowerCase()!=='true'&&c.future!==true&&typeof c._image==='string'&&/^https:\/\//i.test(c._image));
  if(found.length){map.fitBounds(L.latLngBounds(found.map(c=>[c._lat,c._lon])).pad(0.06),{maxZoom:7});renderAutobahn(found);abSetMessage(found.length+' verfügbare Autobahn-Kameras gefunden. Anbieterbilder werden direkt geöffnet.')}
  else{showAutobahnFallback(data.checked+' Straßen geprüft, aber 0 Kameras erhalten.');}
 }catch(e){showAutobahnFallback('Autobahn-Daten konnten nicht geladen werden: '+e.message)}
 finally{if(button)button.disabled=false}
}

window.addEventListener('load',()=>setTimeout(()=>{if(!getSharedMapView())map.setView([25,8],2);setMessage('Über 200.000 Livekameras weltweit. Zahl anklicken oder hineinzoomen – dann Kamera anklicken.')},650));
$('regionHome').onclick=async()=>{map.setView([44.18,-75.93],9);await setMapLayerVisible('usa',true);setMessage('La Fargeville und die verfügbaren, georeferenzierten Kameras der Thousand-Islands-Region werden angezeigt.');};
$('locate').addEventListener('click',()=>{map.setView([25,8],2);setMessage('Weltkarte angezeigt. Wähle eine Kameraquelle.')});
let searchMarker=null,roadLayer=L.geoJSON(null,{style:{color:'#ffbf47',weight:6,opacity:.95}}).addTo(map);
$('search').addEventListener('keydown',async e=>{
 if(e.key!=='Enter')return;
 const q=e.target.value.trim();if(!q)return;
 setMessage('Suche Ort oder Straße …');
 try{
  const r=await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&addressdetails=1&q='+encodeURIComponent(q),{headers:{'Accept':'application/json'}});
  if(!r.ok)throw new Error('Suchdienst antwortet gerade nicht');
  const d=await r.json();if(!d.length){setMessage('Kein passender Ort oder keine Straße gefunden.');return;}
  const hit=d[0],lat=Number(hit.lat),lon=Number(hit.lon);if(!Number.isFinite(lat)||!Number.isFinite(lon))throw new Error('Ungültige Koordinaten');
  if(searchMarker)map.removeLayer(searchMarker);roadLayer.clearLayers();
  const isRoad=(hit.class==='highway'||/road|street|highway/i.test((hit.type||'')+' '+(hit.addresstype||'')));
  let zoom=isRoad?16:Math.max(8,Math.min(14,Number(hit.zoom)||11));
  if(hit.boundingbox&&hit.boundingbox.length===4){const b=hit.boundingbox.map(Number);if(b.every(Number.isFinite)&&Math.abs(b[0]-b[1])>0.0001&&Math.abs(b[2]-b[3])>0.0001)map.fitBounds([[b[0],b[2]],[b[1],b[3]]],{maxZoom:isRoad?16:14});else map.setView([lat,lon],zoom)}else map.setView([lat,lon],zoom);
  searchMarker=L.marker([lat,lon]).addTo(map).bindPopup('<b>'+esc(hit.name||q)+'</b><br>'+esc(hit.display_name||'')).openPopup();
  if(isRoad&&hit.osm_type==='way'&&hit.osm_id){
   try{const overpass='https://overpass-api.de/api/interpreter?data='+encodeURIComponent('[out:json][timeout:12];way('+Number(hit.osm_id)+');out geom;');const rr=await fetch(overpass),jj=await rr.json(),way=jj.elements?.find(x=>x.type==='way'&&Array.isArray(x.geometry));if(way){const coords=way.geometry.map(p=>[p.lat,p.lon]);roadLayer.addData({type:'Feature',geometry:{type:'LineString',coordinates:coords.map(p=>[p[1],p[0]])},properties:{}});map.fitBounds(roadLayer.getBounds().pad(0.08));}}catch(err){console.warn('Straßenlinie konnte nicht geladen werden',err);}
  }
  setMessage((isRoad?'Straße':'Ort')+' gefunden: '+(hit.display_name||hit.name||q)+'. '+(isRoad?'Wenn Kartendaten vorliegen, ist der Straßenverlauf gelb markiert.':'Du kannst jetzt Kameraquellen laden.'));
 }catch(err){setMessage('Suche gerade nicht verfügbar: '+err.message);}
});

/* COMMAND CENTER: public data feeds + shortcuts to all existing explorers */
function commandOpen(){ closeMainMenu();$('commandOverlay').classList.add('open'); refreshCommandCenter(); }
function commandClose(){ $('commandOverlay').classList.remove('open'); }
$('openCommand').addEventListener('click',commandOpen);
$('closeCommand').addEventListener('click',commandClose);
$('commandOverlay').addEventListener('click',e=>{if(e.target===$('commandOverlay'))commandClose();});
async function refreshCommandCenter(){
 await Promise.allSettled([refreshCommandQuakes(),refreshCommandWeather()]);
 $('commandUpdated').textContent=new Date().toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'});
}
async function refreshCommandQuakes(){
 const feed=$('commandFeed');feed.innerHTML='<div class="command-event">USGS-Ereignisse werden geladen …</div>';
 try{
  const r=await fetch('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_hour.geojson',{cache:'no-store'});
  if(!r.ok)throw new Error('HTTP '+r.status);
  const d=await r.json(),events=Array.isArray(d.features)?d.features:[];
  const significant=events.filter(x=>Number(x.properties?.mag)>=4);
  $('commandQuakes').textContent=String(events.length);
  $('commandSignificant').textContent=String(significant.length);
  feed.innerHTML='';
  if(!events.length){feed.innerHTML='<div class="command-event">Keine Erdbebenmeldungen in diesem Feed-Zeitraum.</div>';return;}
  events.slice(0,8).forEach(x=>{
   const p=x.properties||{},coords=x.geometry?.coordinates||[],item=document.createElement('div');item.className='command-event';
   const mag=Number(p.mag),place=String(p.place||'Ort unbekannt');
   item.textContent='M'+(Number.isFinite(mag)?mag.toFixed(1):'—')+' · '+place;
   const meta=document.createElement('small');meta.textContent=new Date(Number(p.time)||Date.now()).toLocaleString('de-DE')+' · USGS';
   item.appendChild(meta);
   if(coords.length>=2&&Number.isFinite(Number(coords[0]))&&Number.isFinite(Number(coords[1]))){
    item.style.cursor='pointer';item.title='Auf Karte zeigen';
    item.addEventListener('click',()=>{map.setView([Number(coords[1]),Number(coords[0])],7);L.circleMarker([Number(coords[1]),Number(coords[0])],{radius:8,color:'#ffbd69',weight:2,fillOpacity:.25}).addTo(map).bindPopup('Erdbeben M'+(Number.isFinite(mag)?mag.toFixed(1):'—')+'<br>'+esc(place)).openPopup();commandClose();});
   }
   feed.appendChild(item);
  });
 }catch(e){$('commandQuakes').textContent='—';$('commandSignificant').textContent='—';feed.innerHTML='<div class="command-event">USGS-Feed gerade nicht erreichbar: '+esc(e.message)+'</div>';}
}
async function refreshCommandWeather(){
 const center=map.getCenter(),box=$('commandWeatherText');
 $('commandWeather').textContent='…';box.textContent='Wetterdaten werden geladen …';
 try{
  const url='https://api.open-meteo.com/v1/forecast?latitude='+encodeURIComponent(center.lat)+'&longitude='+encodeURIComponent(center.lng)+'&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,weather_code&timezone=auto';
  const r=await fetch(url,{cache:'no-store'});if(!r.ok)throw new Error('HTTP '+r.status);
  const d=await r.json(),c=d.current||{};
  if(!Number.isFinite(Number(c.temperature_2m)))throw new Error('Keine aktuellen Wetterwerte');
  $('commandWeather').textContent=Math.round(Number(c.temperature_2m))+' °C';
  box.textContent='Kartenmitte '+center.lat.toFixed(2)+'°, '+center.lng.toFixed(2)+'° · '+Math.round(Number(c.temperature_2m))+' °C · gefühlt '+Math.round(Number(c.apparent_temperature))+' °C · Wind '+Math.round(Number(c.wind_speed_10m))+' km/h · Luftfeuchte '+Math.round(Number(c.relative_humidity_2m))+' % · '+(c.time||'Zeit unbekannt')+' · Open-Meteo';
 }catch(e){$('commandWeather').textContent='—';box.textContent='Wetterdienst nicht erreichbar: '+e.message;}
}
$('commandRefresh').onclick=refreshCommandCenter;
$('commandQuakeRefresh').onclick=refreshCommandQuakes;
$('commandWeatherRefresh').onclick=refreshCommandWeather;
function setCommandMapStyle(style){
 if(!mapLayers[style])return;
 if(map.hasLayer(mapLayers[activeMapStyle]))map.removeLayer(mapLayers[activeMapStyle]);
 activeMapStyle=style;mapLayers[style].addTo(map);
 $('mapStyle').value=style;
 setMessage('Kartenstil geändert: '+(style==='dark'?'Dunkel':'Standard')+'.');
}
$('commandFlights').onclick=()=>{commandClose();openFlightRadar();};
$('commandSpace').onclick=()=>{$('openSpace').click();commandClose();};
$('commandCameras').onclick=()=>{commandClose();setMapLayerVisible('webcams',true);};
$('commandWall').onclick=()=>{$('openWall').click();commandClose();};
$('commandNature').onclick=()=>{commandClose();setMapLayerVisible('nature',true);};
$('commandSights').onclick=()=>{commandClose();setMapLayerVisible('sights',true);};
$('commandRadio').onclick=()=>{$('openRadio').click();commandClose();};


/* Extra live overlays: RainViewer precipitation radar + Finnish AIS and train GPS */
let commandRadarLayer=null,commandRadarFrame=null;
function setCommandStatus(message){const box=$('commandWeatherText');if(box)box.textContent=message;}
async function toggleCommandRadar(){
 if(commandRadarLayer&&map.hasLayer(commandRadarLayer)){map.removeLayer(commandRadarLayer);$('commandRadar').textContent='Niederschlagsradar auf Karte';setCommandStatus('Niederschlagsradar ausgeblendet.');return;}
 const button=$('commandRadar');button.disabled=true;
 try{
  const r=await fetch('https://api.rainviewer.com/public/weather-maps.json',{cache:'no-store'});if(!r.ok)throw new Error('HTTP '+r.status);
  const d=await r.json(),frames=d.radar?.past||[];if(!frames.length)throw new Error('Keine Radaraufnahmen verfügbar');
  commandRadarFrame=frames[frames.length-1];
  if(commandRadarLayer)map.removeLayer(commandRadarLayer);
  commandRadarLayer=L.tileLayer(d.host+commandRadarFrame.path+'/256/{z}/{x}/{y}/2/1_1.png',{opacity:.68,maxNativeZoom:7,maxZoom:20,attribution:'Weather data by <a href="https://www.rainviewer.com/" target="_blank" rel="noopener">RainViewer</a>'});
  commandRadarLayer.addTo(map);button.textContent='Radar ausblenden';
  setCommandStatus('Niederschlagsradar eingeblendet · Aufnahme '+new Date(commandRadarFrame.time*1000).toLocaleString('de-DE')+'. RainViewer liefert vergangene Radarframes (bis ca. 2 Stunden), keine Vorhersage.');
 }catch(e){setCommandStatus('Radar gerade nicht verfügbar: '+e.message);}
 finally{button.disabled=false;}
}
$('commandRadar').onclick=toggleCommandRadar;
async function loadDigitrafficGeoJSON(url,group,label,style,popupBuilder){
 const button=label==='Schiffe' ? $('commandShips') : $('commandTrains');
 button.disabled=true;button.textContent=label+' werden geladen …';
 try{
  const r=await fetch(url,{headers:{Accept:'application/geo+json, application/json','Digitraffic-User':'AtlasLive/1.0 (public map)'},cache:'no-store'});
  if(!r.ok)throw new Error('HTTP '+r.status);
  const d=await r.json();let features=Array.isArray(d.features)?d.features:[];
  if(!features.length&&Array.isArray(d))features=d.map((x,i)=>({type:'Feature',geometry:{type:'Point',coordinates:[Number(x.lon??x.longitude??x.location?.longitude),Number(x.lat??x.latitude??x.location?.latitude)]},properties:x}));
  if(!features.length&&Array.isArray(d.data))features=d.data.map(x=>({type:'Feature',geometry:{type:'Point',coordinates:[Number(x.lon??x.longitude),Number(x.lat??x.latitude)]},properties:x}));
  group.clearLayers();let count=0;
  features.forEach(f=>{
   const coords=f.geometry?.coordinates||[],lon=Number(coords[0]),lat=Number(coords[1]);
   if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)return;
   const p=f.properties||{},marker=L.circleMarker([lat,lon],style);
   marker.bindPopup(popupBuilder(p));marker.addTo(group);count++;
  });
  if(!count)throw new Error('Die API lieferte keine verwertbaren Positionspunkte');
  group.addTo(map);const bounds=L.latLngBounds(group.getLayers().map(m=>m.getLatLng()));map.fitBounds(bounds.pad(.08),{maxZoom:9});
  button.textContent=label+' aktualisieren';
  setCommandStatus(count+' '+label+'-Positionen geladen. Quelle: Fintraffic/Digitraffic, Finnland. Abdeckung ist regional; AIS/GPS kann unvollständig oder verzögert sein.');
 }catch(e){button.textContent=label+' erneut versuchen';setCommandStatus(label+' konnten nicht geladen werden: '+e.message);}
 finally{button.disabled=false;}
}
$('commandShips').onclick=()=>loadDigitrafficGeoJSON('https://meri.digitraffic.fi/api/ais/v1/locations',pointLayers.digitrafficShips,'Schiffe',{radius:5,color:'#72d7ff',weight:1,fillColor:'#168bc2',fillOpacity:.9},p=>'<b>🚢 '+esc(p.name||p.shipName||'AIS-Schiff')+'</b><br>'+esc(p.destination||'Ziel unbekannt')+'<br>Quelle: Fintraffic AIS');
$('commandTrains').onclick=()=>loadDigitrafficGeoJSON('https://rata.digitraffic.fi/api/v1/train-locations/latest',pointLayers.digitrafficTrains,'Züge',{radius:5,color:'#ffe08a',weight:1,fillColor:'#d28a20',fillOpacity:.95},p=>'<b>🚆 Zug '+esc(p.trainNumber??p.train_number??'unbekannt')+'</b><br>'+esc(p.operatorShortCode||p.operator||'Fintraffic')+'<br>Quelle: Digitraffic Rail');


// --- Filterleiste ueber der Karte
(function(){
 const bar=$('mapFilter');if(!bar)return;
 const mk=(key,label,color)=>{const b=document.createElement('button');b.type='button';b.dataset.cat=key;b.innerHTML=(color?'<i style="background:'+color+'"></i>':'')+label;b.className=key===globalCamCategory?'on':'';
  b.onclick=async()=>{globalCamCategory=key;bar.querySelectorAll('button[data-cat]').forEach(x=>x.classList.toggle('on',x===b));
   if(!map.hasLayer(pointLayers.webcams)){const lb=document.querySelector('[data-layer="webcams"]');if(lb)lb.click();else{pointLayers.webcams.addTo(map);await loadGlobalCameraMap()}}else await loadGlobalCameraMap();};
  bar.appendChild(b)};
 mk('','Alle');Object.entries(CAM_CATS).forEach(([k,[l,c]])=>mk(k,l,c));
 const sep=document.createElement('span');sep.className='mf-sep';bar.prepend(sep);
 const ensure=async()=>{if(!map.hasLayer(pointLayers.webcams)){pointLayers.webcams.addTo(map)}await loadGlobalCameraMap()};
 const ex=(id,label,title,fn)=>{const b=document.createElement('button');b.type='button';b.id=id;b.className='mf-extra';b.textContent=label;b.title=title;b.onclick=()=>{fn(b);ensure()};bar.insertBefore(b,sep)};
 ex('mfPicture','🖼 Nur mit Bild','Nur Kameras mit Bild oder Video (ab näherem Zoom)',b=>{camOnlyPicture=!camOnlyPicture;b.classList.toggle('on',camOnlyPicture)});
 ex('mfDay','☀ Tag','Nur Kameras, wo gerade Tag ist',b=>{camDayNight=camDayNight==='day'?'':'day';b.classList.toggle('on',camDayNight==='day');bar.querySelector('#mfNight').classList.remove('on')});
 ex('mfNight','🌙 Nacht','Nur Kameras, wo gerade Nacht ist',b=>{camDayNight=camDayNight==='night'?'':'night';b.classList.toggle('on',camDayNight==='night');bar.querySelector('#mfDay').classList.remove('on')});
})();
// --- Liste/Kacheln umschalten
$('viewportToggle')?.addEventListener('click',e=>{viewportGrid=!viewportGrid;e.currentTarget.textContent=viewportGrid?'☰ Liste':'▦ Kacheln';renderViewportList(viewportRows.length)});
// --- Menue in Reiter
(function(){
 const menu=$('mainMenu'),tabs=$('menuTabs');if(!menu||!tabs)return;
 const tools=menu.querySelector('section.tools');
 const pick=(sel)=>[...menu.querySelectorAll(sel)];
 const groups={
  entdecken:[...pick('#mainMenu > section.tools > label[for="search"], #search, #mainMenu > section.tools > p.note, #mainMenu > section.tools > .row, #globalCamSearchPanel, #viewportPanel, .hub-actions')],
  ebenen:[...pick('#mapMenuGroup, .windy-menu, #abmessage, #citymessage, #flightmessage')],
  staedte:[...pick('.global-cam-citychips')],
  liste:[...pick('#mainMenu > .listhead, #listUpdated, #mainMenu > .filterbox, #mainMenu > .folder-manage, #autobahnList')]
 };
 // Staedte-Chips in eigenen Bereich verschieben
 const cityBox=document.createElement('section');cityBox.className='tab-cities';cityBox.innerHTML='<div class="country-section-head"><strong>🏙️ STÄDTE & THEMEN</strong><span>Ein Klick zeigt die Kameras</span></div>';
 groups.staedte.forEach(n=>cityBox.appendChild(n));tools.appendChild(cityBox);groups.staedte=[cityBox];
 const listHost=$('autobahnList')?.closest('#mainMenu > div')||null;if(listHost&&!groups.liste.includes(listHost))groups.liste.push(listHost);
 const show=(key)=>{Object.entries(groups).forEach(([k,els])=>els.forEach(el=>el.classList.toggle('tab-hidden',k!==key)));tabs.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.tab===key));try{localStorage.setItem('atlasTab',key)}catch{}};
 tabs.querySelectorAll('button').forEach(b=>b.onclick=()=>show(b.dataset.tab));
 let start='entdecken';try{start=localStorage.getItem('atlasTab')||start}catch{}
 show(groups[start]?start:'entdecken');
})();
// --- Webcams beim Start sichtbar
setTimeout(()=>{if(!map.hasLayer(pointLayers.webcams)){const lb=document.querySelector('[data-layer="webcams"]');if(lb)lb.click()}},300);

$('nearMe').onclick=()=>{if(!navigator.geolocation){setMessage('Standort wird von diesem Browser nicht unterstützt.');return}setMessage('Standort wird ermittelt …');navigator.geolocation.getCurrentPosition(p=>{globalCamBboxLock=null;if(!map.hasLayer(pointLayers.webcams))pointLayers.webcams.addTo(map);map.setView([p.coords.latitude,p.coords.longitude],11);setMessage('Kameras in deiner Nähe.');if(window.innerWidth<=760&&typeof closeMainMenu==='function')closeMainMenu()},()=>setMessage('Standort nicht freigegeben. Suche stattdessen einen Ort.'),{timeout:10000,maximumAge:600000})};
$('menuOpenBtn').onclick=()=>$('homeMenuButton').click();

$('camfav').onclick=()=>{const c=currentCatalogCam;if(!c)return;if(camFavs[c.id]){delete camFavs[c.id];setMessage('Aus Favoriten entfernt.')}else{camFavs[c.id]=c;setMessage('Als Favorit gespeichert.')}saveCamFavs();updateCamTools();if(showFavCams)renderViewportList(0)};
$('camshare').onclick=async()=>{const c=currentCatalogCam;if(!c)return;const url=location.origin+location.pathname+'?cam='+encodeURIComponent(c.id);try{if(navigator.share&&matchMedia('(max-width:760px)').matches){await navigator.share({title:c.title||'Live-Kamera',url})}else{await navigator.clipboard.writeText(url);setMessage('Link zur Kamera kopiert.');$('camshare').textContent='✓ Kopiert';setTimeout(()=>$('camshare').textContent='🔗 Link',1500)}}catch{prompt('Link zur Kamera:',url)}};
$('vpFavs').onclick=e=>{showFavCams=!showFavCams;e.currentTarget.classList.toggle('on',showFavCams);renderViewportList(viewportRows.length)};
(async function(){const id=new URLSearchParams(location.search).get('cam');if(!id)return;try{const d=await fetchJsonSafe(OPEN_EYE_API+'/catalog/'+encodeURIComponent(id),18000);const cam=d.item||d.camera||d;if(!cam||!Number.isFinite(Number(cam.lat)))throw new Error('Kamera nicht gefunden');setTimeout(()=>{map.setView([cam.lat,cam.lon],14);openGlobalCamera(cam)},900)}catch(err){setMessage('Geteilte Kamera nicht gefunden: '+err.message)}})();

document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;const o=document.querySelector('.atlas-overlay.open');if(o){const b=o.querySelector('[id^="close"]');if(b)b.click()}});
// v7: Stadtseiten /webcams/<stadt>
if(window.ATLAS_CITY){setTimeout(()=>{try{searchGlobalCity(window.ATLAS_CITY)}catch(e){}},1400)}
// v7: als App installierbar
if('serviceWorker' in navigator&&location.protocol==='https:'){window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}))}
