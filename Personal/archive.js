(()=>{
const $=s=>document.querySelector(s),nav=$('.edges'),stage=$('#stage'),profile=$('#profile');
profile.innerHTML=content.profile;
for(const [id,html] of Object.entries(content)){if(id==='profile')continue;const section=document.createElement('section');section.className='detail';section.id=id;section.hidden=true;section.innerHTML=html;document.querySelector('main').append(section)}
const listing=document.createElement('div');listing.className='profile-projects';profile.querySelector('.profile-copy').append(listing);
let lang='en';try{lang=localStorage.getItem('portfolio-lang')||'en'}catch(e){}
let current=0;const preview=i=>'#project-'+projects[i].id;
const getFeaturedIndices=()=>featured.map(id=>projects.findIndex(p=>p.id===id)).filter(i=>i>=0).slice(0,3);
const name=p=>p[lang==='zh'?'nameZh':'nameEn']||translations[lang]?.[p.nameKey]||p.name;
const desc=p=>p[lang==='zh'?'descZh':'descEn']||translations[lang]?.[p.descKey]||p.desc;
function translate(){document.documentElement.lang=lang==='zh'?'zh-CN':'en';document.querySelectorAll('[data-en][data-zh]').forEach(el=>el.textContent=el.dataset[lang]);document.querySelectorAll('[data-i18n]').forEach(el=>{const v=translations[lang]?.[el.dataset.i18n];if(v!==undefined)el.innerHTML=v;});}
function link(parent,cls,href,text,active=false){const a=document.createElement('a');a.className=cls+(active?' active':'');a.href=href;a.textContent=text;if(active)a.setAttribute('aria-current','page');parent.append(a);return a}
function draw(){const featuredIndices=getFeaturedIndices();const hash=location.hash.slice(1),isProfile=['about','profile','contact'].includes(hash);let detail=hash.startsWith('detail-')?hash.slice(7):null;let i=projects.findIndex(p=>p.id===hash.replace(/^(project|detail)-/,''));if(i>=0)current=i;else if(!hash)current=featuredIndices[0]??0;if(detail&&!document.getElementById('detail-'+detail))detail=null;
current=Math.min(current,projects.length-1);const p=projects[current];stage.hidden=isProfile||!!detail;profile.hidden=!isProfile;document.querySelectorAll('main > .detail').forEach(el=>el.hidden=el.id!=='detail-'+detail);
$('#cover-link').href='#detail-'+p.id;delete $('#cover').dataset.draftPath;$('#cover').src=p.img;$('#cover').alt=p.alt||name(p);$('#caption').textContent=name(p)+'\n'+desc(p);
nav.replaceChildren();link(nav,'profile-nav','#about',lang==='zh'?'王奇妙（个人简介）':'MINNIE WANG (PROFILE)',isProfile);featuredIndices.forEach((j,k)=>{const a=link(nav,'project-nav project-'+(k+1),preview(j),(lang==='zh'?'项目':'PROJECT')+' '+String(k+1).padStart(3,'0'),!isProfile&&detail!=='resume'&&current===j);a.title=name(projects[j])});const toggle=document.createElement('button');toggle.className='top-right';toggle.textContent=lang==='en'?'中文':'EN';toggle.onclick=()=>{lang=lang==='en'?'zh':'en';try{localStorage.setItem('portfolio-lang',lang)}catch(e){}translate();draw()};nav.append(toggle);if(detail)link(nav,'top-left',detail==='resume'?'#about':preview(current),lang==='zh'?'← 返回':'← BACK');
listing.replaceChildren();const title=document.createElement('p');title.textContent=lang==='zh'?'全部作品':'Selected Works / Complete Index';listing.append(title);projects.forEach((p,j)=>{const a=link(listing,'index-entry',preview(j),String(j+1).padStart(3,'0')+' / '+name(p));a.title=desc(p)});
window.dispatchEvent(new Event("portfolio-render"));document.title=(isProfile?'Profile':detail==='resume'?'Résumé':name(p))+' — Minnie Wang';window.scrollTo(0,0);
}
window.portfolio={draw,translate,get lang(){return lang},get current(){return projects[current]},get listing(){return listing}};translate();draw();window.addEventListener('hashchange',draw);document.addEventListener('keydown',e=>{if(window.portfolioEditing||stage.hidden||e.altKey||e.ctrlKey||e.metaKey||e.target.matches('button,input,textarea'))return;if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();location.hash=preview((current+(e.key==='ArrowRight'?1:projects.length-1))%projects.length)}});stage.addEventListener('click',e=>{if(!window.portfolioEditing&&e.target===stage)location.hash=preview((current+1)%projects.length)});
})();
