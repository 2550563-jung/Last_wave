// v129: 계정은 게임 모음 계정 하나만.
// - 라스트 웨이브 자체 계정 삭제 버튼을 없앤다 (서버에서도 막힘).
// - 예전에 라스트 웨이브에서 따로 만든 계정이 있으면, 주인이 그 아이디·비밀번호로 기록을 지금 계정으로 옮기고
//   예전 계정은 지운다. 2027-01-15 0시(한국)까지만, 그 뒤 옮기지 않은 예전 계정은 서버에서 자동 삭제된다.
(function(){
  const DEADLINE=Date.parse("2027-01-15T00:00:00+09:00");
  const $id=id=>document.getElementById(id);

  const del=$id("accountDeleteButton");
  if(del){ del.hidden=true; del.style.display="none"; del.onclick=null; }

  const form=$id("accountForm");
  if(!form||Date.now()>=DEADLINE) return;
  const box=document.createElement("div");
  box.id="lwImportBox";
  box.hidden=true;
  box.style.cssText="margin-top:14px;padding:12px;border:1px solid rgba(255,255,255,.2);border-radius:12px;text-align:left";
  box.innerHTML=
    '<b>예전 라스트 웨이브 계정 옮기기</b>'+
    '<p style="margin:6px 0 10px;font-size:.9em;opacity:.85">예전에 라스트 웨이브에서 따로 만든 계정이 있다면, 그 아이디와 비밀번호를 넣어 기록을 지금 계정으로 옮기세요. '+
    '예전 계정의 진행도(레벨·업적 등)가 지금 진행도를 대신하고, 랭킹 기록은 더 높은 쪽이 남아요. 옮긴 뒤 예전 계정은 지워져요. '+
    '<b>2027년 1월 15일</b>까지 옮기지 않은 예전 계정은 자동으로 삭제돼요.</p>'+
    '<div class="account-grid">'+
    '<input id="lwImportUser" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="20" placeholder="예전 아이디">'+
    '<input id="lwImportPw" type="password" autocomplete="off" maxlength="72" placeholder="예전 비밀번호">'+
    '</div>'+
    '<div class="account-actions"><button id="lwImportButton" class="btn" type="button">기록 옮기기</button></div>'+
    '<div id="lwImportMsg" class="account-field-status"></div>';
  form.insertAdjacentElement("afterend",box);

  const loggedIn=()=>{
    try{ return Boolean(window.Hub&&Hub.user()&&typeof currentAccountUser!=="undefined"&&currentAccountUser&&currentAccountUser.id); }
    catch(e){ return false; }
  };
  const refresh=()=>{ box.hidden=!loggedIn(); };
  refresh();
  setInterval(refresh,1500);

  $id("lwImportButton").onclick=async()=>{
    const msg=$id("lwImportMsg"), user=$id("lwImportUser").value.trim(), pw=$id("lwImportPw").value;
    if(!user||!pw){ msg.textContent="예전 아이디와 비밀번호를 넣어 주세요."; return; }
    if(!confirm(`예전 계정 '${user}'의 기록을 지금 계정으로 옮기고, 예전 계정은 지울까요?\n(예전 계정의 진행도가 지금 진행도를 대신해요)`)) return;
    const button=$id("lwImportButton");
    button.disabled=true; msg.textContent="옮기는 중...";
    try{
      const r=await Hub.importLastWave(user,pw);
      if(!r||r.ok===false){ msg.textContent=(r&&r.message)||"옮기지 못했어요."; return; }
      $id("lwImportPw").value="";
      if(typeof hubConnect==="function") await hubConnect();
      msg.textContent="기록을 옮겼어요! 예전 계정은 지워졌어요. 화면을 새로 불러올게요.";
      setTimeout(()=>location.reload(),1500);
    }catch(e){
      msg.textContent=(e&&e.message)||"옮기지 못했어요.";
    }finally{
      button.disabled=false;
    }
  };
})();
