(() => {
  "use strict";
  const CONFIG = { GOALS: {formFill: "form_fill", formSubmit: "form_submit"} };
  const $ = (s, c) => (c || document).querySelector(s);
  const $$ = (s, c) => Array.from((c || document).querySelectorAll(s));

  /* ---------- Цели: Яндекс Метрика + dataLayer (для GTM) ---------- */
  const goal = name => {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ event: name });
    if (typeof window.ym === "function" && window.YM_ID) window.ym(window.YM_ID, "reachGoal", name);
  };

  /* ---------- Мягкое появление при прокрутке ---------- */
  const items = $$("[data-fade]");
  // небольшая задержка по порядку внутри одного родителя: карточки и пункты идут друг за другом
  items.forEach(el => {
    const sibs = Array.from(el.parentElement.children).filter(n => n.hasAttribute("data-fade"));
    el.style.setProperty("--d", Math.min(sibs.indexOf(el), 5));
  });
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(entries => entries.forEach(e => {
      if (!e.isIntersecting) return;
      e.target.classList.add("is-in");
      io.unobserve(e.target);
    }), { rootMargin: "0px 0px -8% 0px" });
    items.forEach(el => io.observe(el));
  } else {
    items.forEach(el => el.classList.add("is-in"));
  }

  const bar=$('#bar'), dock=$('#dock'), modal=$('#modal'), form=$('#leadForm');
  const success=$('#success'), status=$('.form__status'), submit=$('button[type=submit]',form);
  const name=$('#f-name'),phone=$('#f-phone'),email=$('#f-email'),consent=$('#f-consent'),ads=$('#f-ads');
  const nav=()=>{
    const past=$('.hero').getBoundingClientRect().bottom<=64;
    bar.classList.toggle('is-on',past);
    bar.inert=!past;
    const show=$('.hero').getBoundingClientRect().bottom<=0 && $('#quiz').getBoundingClientRect().top>innerHeight;
    dock.classList.toggle('is-on',show);
    dock.inert=!show;
  };
  addEventListener('scroll',nav,{passive:true});addEventListener('resize',nav);nav();

  /* ---------- Видео: само стартует без звука, когда блок на экране; на телефоне лёгкая версия ---------- */
  const video=$('#video'),calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(video&&!calm&&'IntersectionObserver' in window){
    video.muted=true; // без этого браузеры не дают автозапуск
    const load=()=>{if(!video.src){video.src=Math.min(innerWidth,innerHeight)<800?video.dataset.srcSd:video.dataset.srcHd;video.preload='auto'}};
    // начинаем грузить заранее, за экран до блока
    new IntersectionObserver((e,o)=>{if(e[0].isIntersecting){load();o.disconnect()}},{rootMargin:'100% 0px'}).observe(video);
    // играем, пока видно, и ставим на паузу, когда ушли
    new IntersectionObserver(e=>{
      if(e[0].isIntersecting){load();video.play().catch(()=>{})}else video.pause();
    },{threshold:.25}).observe(video);
  }
  let tried=false, filled=false, busy=false, settings, widget, pending;
  const preview='Предпросмотр. Отправка заявок пока не подключена.';
  const readConfig=async()=>{
    if(location.protocol==='file:')return null;
    try{
      const res=await fetch('api/session',{cache:'no-store',signal:AbortSignal.timeout(6000)});
      if(!res.ok)return null;
      const cfg=await res.json();
      return cfg.enabled && cfg.challenge ? cfg:null;
    }catch{return null}
  };
  $$('[data-catalog]').forEach(button=>button.addEventListener('click',()=>{
    if(!busy){
      settings=readConfig();
      form.hidden=false;success.hidden=true;tried=false;status.textContent='';
      $$('[aria-invalid]',form).forEach(el=>el.removeAttribute('aria-invalid'));
      $$('.field__err').forEach(el=>el.hidden=true);
    }
    modal.showModal();modal.scrollTop=0;name.focus({preventScroll:true});
  }));
  $$('[data-close]').forEach(el=>el.onclick=()=>modal.close());
  modal.addEventListener('click',e=>{
    const r=modal.getBoundingClientRect();
    if(e.target===modal && (e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))modal.close();
  });
  const digits=v=>v.replace(/\D/g,'');
  function mask(v){
    let d=digits(v);
    if(v.startsWith('+7') || (d.length===11 && /^[78]/.test(d)))d=d.slice(1);
    if(d.length===11 && /^[78]/.test(d))d=d.slice(1);
    const n=d.slice(0,10);
    return '+7'+(n?' ('+n.slice(0,3):'')+(n.length>3?') '+n.slice(3,6):'')+(n.length>6?'-'+n.slice(6,8):'')+(n.length>8?'-'+n.slice(8,10):'');
  }
  phone.onfocus=()=>{if(!phone.value)phone.value='+7 '};
  phone.onblur=()=>{if(digits(phone.value).length<2)phone.value=''};
  phone.addEventListener('input',()=>{phone.value=mask(phone.value)});
  const nameOk=()=> (name.value.match(/\p{L}/gu)||[]).length>=2;
  const phoneOk=()=> /^7[3489]\d{9}$/.test(digits(phone.value))&&!/(\d)\1{9}$/.test(digits(phone.value));
  const emailOk=()=> !email.value.trim()||/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.value.trim());
  function validate(){
    let first;
    for(const [el,ok] of [[name,nameOk()],[phone,phoneOk()],[email,emailOk()],[consent,consent.checked],[ads,ads.checked]]){
      el.setAttribute('aria-invalid',String(!ok));el.setAttribute('aria-describedby',el.id+'-err');
      $('#'+el.id+'-err').hidden=ok;
      if(!ok && !first)first=el;
    }
    return first;
  }
  form.oninput=()=>{
    if(tried)validate();
    if(!filled && nameOk() && phoneOk() && !form.elements.website.value){goal(CONFIG.GOALS.formFill);filled=true}
  };
  async function captcha(key){
    if(!key)return '';
    if(!window.smartCaptcha)await new Promise((resolve,reject)=>{
      const s=document.createElement('script');
      s.src='https://smartcaptcha.cloud.yandex.ru/captcha.js?render=onload&hl=ru';
      s.onload=resolve;s.onerror=reject;document.head.append(s);
    });
    if(widget===undefined){
      $('#captcha').hidden=false;
      widget=window.smartCaptcha.render('captcha',{sitekey:key,invisible:true,callback:token=>pending?.(token)});
    }else window.smartCaptcha.reset(widget);
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{pending=null;reject(Error())},90000);
      pending=t=>{clearTimeout(timer);pending=null;resolve(t)};
      window.smartCaptcha.execute(widget);
    });
  }
  form.onsubmit=async e=>{
    e.preventDefault();
    if(busy)return;
    tried=true;
    const bad=validate();
    if(bad){bad.focus();return}
    if(form.elements.website.value)return;
    busy=true;submit.disabled=true;submit.setAttribute('aria-busy','true');status.textContent='Проверяем данные…';
    try{
      const cfg=await settings;
      if(!cfg){status.textContent=preview;return}
      const data=Object.fromEntries(new FormData(form));
      const query=new URLSearchParams(location.search);
      for(const k in data)if(k.startsWith('utm_'))data[k]=(query.get(k)||'').slice(0,250);
      Object.assign(data,{phone:'+'+digits(phone.value),consent:true,ads_consent:true,challenge:cfg.challenge,token:await captcha(cfg.key)});
      if(!modal.open)return;
      const res=await fetch('api/catalog',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(16000)});
      const result=await res.json();
      if(!res.ok || result.accepted!==true){
        status.textContent=res.status===409?'Заявка с этим номером уже отправлена.':res.status===429?'Слишком много попыток. Попробуйте позже.':'Заявка не отправлена. Попробуйте ещё раз.';
        settings=readConfig();return;
      }
      goal(CONFIG.GOALS.formSubmit);form.reset();tried=false;status.textContent='';
      form.hidden=true;success.hidden=false;success.focus();modal.scrollTop=0;
    }catch{
      status.textContent='Не удалось подтвердить отправку. Проверьте соединение и попробуйте ещё раз.';
      settings=readConfig();
    }finally{busy=false;submit.disabled=false;submit.removeAttribute('aria-busy')}
  };
})();


