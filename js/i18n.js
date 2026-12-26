/* Locale selection is independent of quiz state. Answers are compared in the
   source language, even when two translations happen to sound alike. */
const I18n=(()=>{
  const names={
    ja:'日本語',en:'English',es:'Español','pt-BR':'Português (Brasil)',
    'zh-Hans':'简体中文',fr:'Français',de:'Deutsch',ko:'한국어',ru:'Русский',
    it:'Italiano','zh-Hant':'繁體中文',id:'Bahasa Indonesia',tr:'Türkçe',vi:'Tiếng Việt',th:'ไทย'
  };
  const supported=code=>Object.prototype.hasOwnProperty.call(names,code);
  function match(tag){
    try{
      const {language,script,region}=new Intl.Locale(tag);
      if(language==='zh')return script==='Hant'||(!script&&['TW','HK','MO'].includes(region))?'zh-Hant':'zh-Hans';
      if(language==='pt')return 'pt-BR';
      if(supported(language))return language;
    }catch{}
  }
  const key='korenanda-language';
  let saved;
  try{saved=localStorage.getItem(key)}catch{}
  const requested=new URLSearchParams(location.search).get('lang');
  let lang=supported(requested)?requested:supported(saved)?saved:
    [...(navigator.languages||[]),navigator.language].map(match).find(Boolean)||'en';
  function t(key,...args){
    return MESSAGES[lang][key].replace(/\{(\d+)\}/g,(_,i)=>args[i]);
  }
  const answer=word=>lang==='ja'?word:ANSWERS[lang][word];
  const select=document.getElementById('language');
  for(const [code,name] of Object.entries(names)){
    const opt=new Option(name,code);
    opt.lang=code;
    select.add(opt);
  }
  function render(){
    select.value=lang;
    const lab=document.getElementById('lab');
    lab.textContent=lang==='ja'?'カメレオンJPの実験場':'ChameleonJP Lab';
    lab.search='?lang='+encodeURIComponent(lang);
    document.documentElement.lang=lang;
    document.title=t('title');
    document.querySelector('meta[name=description]').content=t('intro')+' '+t('playHint');
    const logo=document.querySelector('h1');
    const letters=['ja','ko','zh-Hans','zh-Hant','ru'].includes(lang)?t('title').replaceAll(' ',''):'KORENANDA';
    logo.classList.toggle('wide',letters.length>6);
    logo.replaceChildren(...Array.from(letters,ch=>{
      const tile=document.createElement('span');
      tile.textContent=ch;
      return tile;
    }));
    document.querySelectorAll('[data-t]').forEach(e=>e.textContent=t(e.dataset.t));
    document.querySelectorAll('[data-label]').forEach(e=>e.setAttribute('aria-label',t(e.dataset.label)));
  }
  select.onchange=()=>{
    lang=select.value;
    try{localStorage.setItem(key,lang)}catch{}
    if(requested){
      const url=new URL(location.href);
      url.searchParams.set('lang',lang);
      try{history.replaceState(history.state,'',url)}catch{}
    }
    render();
    document.dispatchEvent(new Event('localechange'));
  };
  render();
  return {t,answer,get lang(){return lang}};
})();
