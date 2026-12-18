// v131: 계정 닉네임을 처음 한 번만이 아니라 7일에 한 번 바꿀 수 있다 (계정 서버 accounts v68).
// 바꾸면 내 랭킹 기록의 이름도 서버에서 같이 바뀐다.
(function(){
  const loggedIn=()=>{ try{ return Boolean(currentAccountUser&&currentAccountUser.id&&currentAccountToken); }catch(e){ return false; } };
  const saveBtn=()=>document.getElementById("nicknameSaveButton");

  const baseUpdate=updateAccountIdentityUi;
  updateAccountIdentityUi=function(){
    const r=baseUpdate.apply(this,arguments);
    if(loggedIn()&&currentAccountUser.nickname){
      ui.nicknameInput.readOnly=Boolean(IS_MOBILE);
      if(saveBtn()) saveBtn().disabled=false;
      ui.nicknameStatus.textContent=`닉네임: ${currentAccountUser.nickname} · 7일에 한 번 바꿀 수 있어요.`;
    }
    return r;
  };

  const baseSave=saveNickname;
  saveNickname=async function(){
    if(!loggedIn()||!currentAccountUser.nickname) return baseSave.apply(this,arguments);
    const nickname=safeText(ui.nicknameInput.value,16);
    if(nickname.length<2){ ui.nicknameStatus.textContent="닉네임은 2~16자로 입력하세요."; return false; }
    if(nickname===currentAccountUser.nickname){ ui.nicknameStatus.textContent="지금 닉네임과 같아요."; return false; }
    if(!confirm(`닉네임을 '${nickname}'(으)로 바꿀까요?\n바꾸면 7일 동안 다시 바꿀 수 없어요.`)){ ui.nicknameInput.value=currentAccountUser.nickname; return false; }
    ui.nicknameStatus.textContent="닉네임 바꾸는 중...";
    try{
      const data=await accountRequest("setNickname",{nickname});
      currentAccountUser.nickname=data.account.nickname;
      save.nickname=data.account.nickname;
      save.playerId=currentAccountUser.id;
      persist({cloud:false});
      updateAccountIdentityUi();
      ui.nicknameStatus.textContent=`닉네임을 '${save.nickname}'(으)로 바꿨어요. 랭킹 이름도 같이 바뀌어요. (다음 변경은 7일 뒤)`;
      return true;
    }catch(error){
      ui.nicknameInput.value=currentAccountUser.nickname;
      const code=error&&error.code;
      ui.nicknameStatus.textContent=
        code==="NICKNAME_TAKEN"?"이미 다른 사람이 쓰는 닉네임이에요.":
        (code==="NICKNAME_COOLDOWN"||code==="NICKNAME_SAME"||code==="NICKNAME_INVALID")&&error.message?error.message:
        `닉네임을 바꾸지 못했어요: ${friendlyAuthError(error,"닉네임 변경")}`;
      return false;
    }
  };

  // 휴대폰: 닉네임이 이미 있는 계정도 입력창이 열리게 (예전 화면은 잠겨 있었음)
  const basePortal=openMobileTextPortal;
  openMobileTextPortal=function(target){
    if(target&&target.id==="nicknameInput"&&loggedIn()&&currentAccountUser.nickname){
      const keep=currentAccountUser.nickname;
      currentAccountUser.nickname=null;
      try{ return basePortal.apply(this,arguments); }
      finally{ currentAccountUser.nickname=keep; }
    }
    return basePortal.apply(this,arguments);
  };

  try{ updateAccountIdentityUi(); }catch(e){}
})();
