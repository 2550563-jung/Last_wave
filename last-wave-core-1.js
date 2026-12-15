
"use strict";

/* =========================================================
   설정
========================================================= */

const SUPABASE_URL =
  "https://nkeeayhodmauifevmaga.supabase.co";

const SUPABASE_PUBLISHABLE_KEY =
  "sb_publishable_u7M3MApb_n-h-5gAUe4rTg_fN2kj4yW";

const RANKINGS_URL =
  SUPABASE_URL +
  "/functions/v1/rankings";

// Daily boards live in their own function, one board per Korean calendar day.
const DAILY_RANKINGS_URL =
  SUPABASE_URL +
  "/functions/v1/daily-rankings";

const ACCOUNTS_URL =
  SUPABASE_URL +
  "/functions/v1/accounts";

const ADMIN_AUTH_URL =
  SUPABASE_URL +
  "/functions/v1/admin-auth";

const GAME_VERSION="v128";

/*
  여기에 네가 정한 관리자 비밀번호를 입력.
*/
/* v88: 관리자 비밀번호를 공개 클라이언트에 보관하지 않는다. */
/* 관리자 비밀번호는 공개 클라이언트가 아닌 Supabase Edge Function에서 검증한다. */
const DEV_PASSWORD = null;

/* =========================================================
   유틸
========================================================= */

const $ =
  id =>
    document.getElementById(id);

const clamp =
  (value,min,max) =>
    Math.max(
      min,
      Math.min(
        max,
        value
      )
    );

const lerp =
  (a,b,t) =>
    a+
    (b-a)*
    t;

const random =
  (min,max) =>
    min+
    Math.random()*
    (max-min);

function distance(
  a,
  b
){

  return Math.hypot(
    a.x-b.x,
    a.y-b.y
  );

}

function safeText(
  value,
  max=16
){

  return String(
    value ||
    ""
  )
    .normalize(
      "NFKC"
    )
    .replace(
      /[<>]/g,
      ""
    )
    .trim()
    .slice(
      0,
      max
    );

}

function formatNumber(
  value
){

  return Math.floor(
    Number(
      value
    ) ||
    0
  ).toLocaleString();

}

function createId(){

  if(
    globalThis.crypto &&
    typeof globalThis.crypto.randomUUID ===
      "function"
  ){

    return globalThis.crypto.randomUUID();

  }

  /*
    file:// 또는 일부 모바일 브라우저처럼 randomUUID를
    사용할 수 없는 환경에서도 Supabase uuid 인자에 넣을 수 있는
    정상적인 UUID v4 형식을 만든다.
  */
  const bytes=
    new Uint8Array(16);

  if(
    globalThis.crypto &&
    typeof globalThis.crypto.getRandomValues ===
      "function"
  ){

    globalThis.crypto.getRandomValues(bytes);

  }else{

    for(let i=0;i<16;i++){
      bytes[i]=Math.floor(Math.random()*256);
    }

  }

  bytes[6]=
    (bytes[6]&0x0f)|0x40;

  bytes[8]=
    (bytes[8]&0x3f)|0x80;

  const hex=
    [...bytes].map(value=>value.toString(16).padStart(2,"0"));

  return (
    hex.slice(0,4).join("")+"-"+
    hex.slice(4,6).join("")+"-"+
    hex.slice(6,8).join("")+"-"+
    hex.slice(8,10).join("")+"-"+
    hex.slice(10,16).join("")
  );

}

function isValidUuid(value){

  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    .test(String(value||""));

}

function showOverlay(
  element
){

  if(element){

    element.style.display=
      "flex";

  }

}

function hideOverlay(
  element
){

  if(element){

    element.style.display=
      "none";

  }

}

function seededRandom(
  seed
){

  let value=
    Number(seed) >>>
    0;

  return () => {

    value +=
      0x6D2B79F5;

    let t=
      value;

    t=
      Math.imul(
        t ^
        (
          t >>>
          15
        ),
        t |
        1
      );

    t ^=
      t+
      Math.imul(
        t ^
        (
          t >>>
          7
        ),
        t |
        61
      );

    return (
      (
        t ^
        (
          t >>>
          14
        )
      ) >>>
      0
    )/
    4294967296;

  };

}

function stringHash(
  text
){

  let hash=
    2166136261;

  for(
    let i=0;
    i<text.length;
    i++
  ){

    hash ^=
      text.charCodeAt(
        i
      );

    hash=
      Math.imul(
        hash,
        16777619
      );

  }

  return hash >>>
    0;

}

/* =========================================================
   Supabase
========================================================= */

let sbClient=
  null;

const SUPABASE_REQUEST_TIMEOUT=18000;

function isNetworkFetchError(error){
  const text=String(error?.message||error||"").toLowerCase();
  return (
    error?.name==="AbortError" ||
    /failed to fetch|networkerror|load failed|network request failed|err_name_not_resolved|err_internet_disconnected/.test(text)
  );
}

async function supabaseFetch(input,init={}){
  const controller=new AbortController();
  const externalSignal=init.signal;
  let externalAbortHandler=null;

  if(externalSignal){
    if(externalSignal.aborted){
      controller.abort(externalSignal.reason);
    }else{
      externalAbortHandler=()=>controller.abort(externalSignal.reason);
      externalSignal.addEventListener("abort",externalAbortHandler,{once:true});
    }
  }

  const timer=setTimeout(()=>controller.abort(new DOMException("Supabase request timeout","AbortError")),SUPABASE_REQUEST_TIMEOUT);

  try{
    return await fetch(input,{...init,signal:controller.signal});
  }finally{
    clearTimeout(timer);
    if(externalSignal&&externalAbortHandler){
      externalSignal.removeEventListener("abort",externalAbortHandler);
    }
  }
}

try{

  if(
    window.supabase &&
    SUPABASE_PUBLISHABLE_KEY
  ){

    sbClient=
      window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_PUBLISHABLE_KEY,
        {
          global:{fetch:supabaseFetch},
          auth:{
            persistSession:true,
            autoRefreshToken:true,
            detectSessionInUrl:true
          },
          realtime:{
            params:{eventsPerSecond:40}
          }
        }
      );

  }

}catch(
  error
){

  console.error(
    "Supabase 초기화 오류",
    error
  );

}

/* =========================================================
   UI
========================================================= */

const ui={

  menu:$("menu"),
  multiMenu:$("multiMenu"),
  lobby:$("lobby"),
  levelUp:$("levelUp"),
  shop:$("shop"),
  pauseMenu:$("pauseMenu"),
  help:$("help"),
  rankings:$("rankings"),
  gameOver:$("gameOver"),
  resetDataOverlay:$("resetDataOverlay"),
  accountDeleteOverlay:$("accountDeleteOverlay"),
  adminLogin:$("adminLogin"),
  adminPanel:$("adminPanel"),

  wave:$("waveText"),
  enemies:$("enemyText"),
  score:$("scoreText"),
  money:$("moneyText"),
  level:$("levelText"),
  ult:$("ultText"),

  hp:$("hpText"),
  hpFill:$("hpFill"),
  shieldFill:$("shieldFill"),
  xpFill:$("xpFill"),

  nicknameHud:$("nicknameHud"),
  nicknameInput:$("nicknameInput"),
  nicknameStatus:$("nicknameStatus"),
  accountUsernameInput:$("accountUsernameInput"),
  accountPasswordInput:$("accountPasswordInput"),
  accountAutoLoginToggle:$("accountAutoLoginToggle"),
  accountIdStatus:$("accountIdStatus"),
  deleteAccountConfirmInput:$("deleteAccountConfirmInput"),
  deleteExpectedAccountId:$("deleteExpectedAccountId"),
  deleteAccountMatchText:$("deleteAccountMatchText"),
  accountStatus:$("accountStatus"),
  profilePrismText:$("profilePrismText"),
  profilePrestigeText:$("profilePrestigeText"),
  resetNicknameInput:$("resetNicknameInput"),
  resetExpectedNickname:$("resetExpectedNickname"),
  resetMatchText:$("resetMatchText"),
  profileLevelText:$("profileLevelText"),
  profileRunsText:$("profileRunsText"),
  profileKillsText:$("profileKillsText"),
  profileBestText:$("profileBestText"),
  profileProgressFill:$("profileProgressFill"),

  weaponName:$("weaponName"),
  weaponInfo:$("weaponInfo"),

  missionName:$("missionName"),
  missionText:$("missionText"),

  bossHud:$("bossHud"),
  bossName:$("bossName"),
  bossFill:$("bossFill"),

  danger:$("dangerHud"),
  network:$("networkHud"),

  effects:$("effects"),
  message:$("message"),

  coreText:$("coreText"),
  jobGrid:$("jobGrid"),
  shopMoney:$("shopMoney"),

  roomCodeText:$("roomCodeText"),
  lobbyStatus:$("lobbyStatus"),
  lobbyPlayers:$("lobbyPlayers"),

  levelChoices:$("levelChoices"),

  rankingList:$("rankingList"),

  resultGrid:$("resultGrid"),
  rankingResult:$("rankingResult"),

  mobileUlt:$("mobileUltText"),

  timeText:$("timeText"),
  genderSelect:$("genderSelect"),
  graphicsSelect:$("graphicsSelect"),
  petSelect:$("petSelect"),
  petLoadoutSummary:$("petLoadoutSummary"),
  petLoadoutButtons:$("petLoadoutButtons"),
  soundSelect:$("soundSelect"),
  bgmVolume:$("bgmVolume"),
  bgmVolumeText:$("bgmVolumeText"),
  sfxVolume:$("sfxVolume"),
  sfxVolumeText:$("sfxVolumeText"),
  gunVolume:$("gunVolume"),
  gunVolumeText:$("gunVolumeText"),
  petGrid:$("petGrid"),
  fusionGrid:$("fusionGrid"),
  meleeGrid:$("meleeGrid"),
  publicRoomList:$("publicRoomList"),
  publicRoomStatus:$("publicRoomStatus"),
  errorOverlay:$("errorOverlay"),
  errorMessage:$("errorMessage")

};

let messageTimer=
  null;

function showMessage(
  title,
  subtitle="",
  duration=1.5
){

  ui.message.textContent=
    "";

  const main=
    document.createElement(
      "span"
    );

  main.textContent=
    title;

  ui.message.append(
    main
  );

  if(subtitle){

    const small=
      document.createElement(
        "small"
      );

    small.textContent=
      subtitle;

    ui.message.append(
      small
    );

  }

  ui.message.classList.add(
    "show"
  );

  clearTimeout(
    messageTimer
  );

  messageTimer=
    setTimeout(
      () => {

        ui.message.classList.remove(
          "show"
        );

      },
      duration*
      1000
    );

}

/* =========================================================
   저장
========================================================= */

const STORE_KEY=
  "lastWaveEvolutionStableBossFix";

const defaultSave={

  prism:0,

  credits:0,
  relics:0,
  talentTokens:0,
  achievementsV82:{},
  weaponMasteryV82:{},
  jobTalentsV82:{},
  ownedSkinsV82:["default"],
  selectedSkinV82:"default",
  permanentUpgradesV82:{},
  selectedDifficultyV82:"nightmare",
  difficultyBestV82:{},
  bossKillsV82:0,
  eventsCompletedV82:0,

  profileXp:0,

  localPlayerId:"",

  ownedJobs:[
    "soldier"
  ],

  selectedJob:
    "soldier",

  nickname:"",

  playerId:"",

  autoMode:false,

  bestWave:0,

  bestScore:0,

  totalRuns:0,

  totalKills:0,

  prestige:0,

  unlockedEvolutions:{},

  weaponMastery:{},

  ultimateBranches:{},

  gender:"male",

  graphicsMode:"normal",

  selectedPet:"drone",

  selectedPets:["drone"],

  ownedPets:["drone"],

  petDataResetVersion:71,


  soundEnabled:true,

  bgmVolume:.34,

  sfxVolume:.68,

  gunVolume:.24,

  cloudProfileUpdatedAt:0

};

function loadSave(){

  let loaded={};

  try{

    loaded=
      JSON.parse(
        localStorage.getItem(
          STORE_KEY
        ) ||
        "{}"
      );

  }catch(
    error
  ){

    console.warn(
      error
    );

  }

  const result={

    ...JSON.parse(
      JSON.stringify(
        defaultSave
      )
    ),

    ...loaded

  };

  /* v47 데이터 마이그레이션 */
  if(loaded.prism===undefined){
    result.prism=Math.max(0,Math.floor(Number(loaded.cores)||0));
  }
  result.prism=Math.max(0,Math.floor(Number(result.prism)||0));

  if(loaded.profileXp===undefined){
    result.profileXp=
      Math.max(0,Math.floor(Number(result.totalRuns)||0))*25+
      Math.max(0,Math.floor(Number(result.totalKills)||0));
  }
  result.profileXp=Math.max(0,Number(result.profileXp)||0);

  if(!isValidUuid(result.localPlayerId)){
    result.localPlayerId=isValidUuid(result.playerId)?result.playerId:createId();
  }

  if(
    !Array.isArray(
      result.ownedJobs
    )
  ){

    result.ownedJobs=[
      "soldier"
    ];

  }

  if(
    !result.ownedJobs.includes(
      "soldier"
    )
  ){

    result.ownedJobs.unshift(
      "soldier"
    );

  }

  /*
    v71 펫 데이터 구조 마이그레이션.
    요청에 따라 기존 버전의 보유/장착 펫 데이터는 v71 최초 실행 시
    기본 정찰 드론 상태로 한 번 초기화한다.
  */
  if(
    Math.floor(
      Number(
        loaded.petDataResetVersion
      ) ||
      0
    )<
    71
  ){
    result.ownedPets=[
      "drone"
    ];

    result.selectedPets=[
      "drone"
    ];

    result.selectedPet=
      "drone";

    result.petDataResetVersion=
      71;
  }

  if(
    !Array.isArray(
      result.ownedPets
    )
  ){
    result.ownedPets=[
      "drone"
    ];
  }

  result.ownedPets=
    [
      ...new Set(
        result.ownedPets.filter(
          value =>
            typeof value===
            "string" &&
            value
        )
      )
    ];

  if(
    !result.ownedPets.includes(
      "drone"
    )
  ){
    result.ownedPets.unshift(
      "drone"
    );
  }

  if(
    !Array.isArray(
      result.selectedPets
    )
  ){
    result.selectedPets=
      result.selectedPet
        ?
        [
          result.selectedPet
        ]
        :
        [];
  }

  result.selectedPets=
    [
      ...new Set(
        result.selectedPets.filter(
          value =>
            typeof value===
              "string" &&
            result.ownedPets.includes(
              value
            )
        )
      )
    ]
      .slice(
        0,
        Math.max(
          2,
          2+
          Math.max(
            0,
            Math.floor(
              Number(
                result.prestige
              ) ||
              0
            )
          )
        )
      );

  if(
    !result.selectedPets.length
  ){
    result.selectedPets=[
      "drone"
    ];
  }

  result.selectedPet=
    result.selectedPets[0] ||
    "";

  result.petDataResetVersion=
    71;

  result.totalRuns=
    Math.max(0,Math.floor(Number(result.totalRuns)||0));

  result.totalKills=
    Math.max(0,Math.floor(Number(result.totalKills)||0));

  result.bestWave=
    Math.max(0,Math.floor(Number(result.bestWave)||0));

  result.bestScore=
    Math.max(0,Math.floor(Number(result.bestScore)||0));

  /*
    예전 버전에서 file:// 환경의 임시 문자열 ID가 저장됐을 수 있다.
    공개 방 RPC의 p_player_id는 uuid 타입이므로 잘못된 ID는 자동 교체한다.
  */
  if(
    !isValidUuid(
      result.playerId
    )
  ){

    result.playerId=
      result.localPlayerId;

  }

  return result;

}

const save=
  loadSave();

/*
  모든 로컬 진행도 저장의 단일 진입점.
  v51 계정 동기화 패치 과정에서 이 함수가 빠져 applyGraphicsMode 등
  기존 코드가 persist()를 호출할 때 ReferenceError가 발생했다.

  로컬 저장은 즉시 수행하고, 계정 클라우드 동기화는 별도의
  지연/병합 큐를 통해 처리해서 Auth 요청이 폭주하지 않게 한다.
*/
function persist(options={}){

  try{
    localStorage.setItem(
      STORE_KEY,
      JSON.stringify(save)
    );
  }catch(error){
    console.warn(
      "로컬 저장 실패",
      error
    );
  }

  if(options.cloud===false){
    return;
  }

  /*
    scheduleCloudProfileSync는 함수 선언이라 아래쪽에 정의되어 있어도
    실제 persist 실행 시점에는 사용할 수 있다. 로그인하지 않은 경우
    함수 내부에서 즉시 종료한다.
  */
  if(typeof scheduleCloudProfileSync==="function"){
    const delay=
      Number.isFinite(Number(options.cloudDelay))
        ? Math.max(0,Number(options.cloudDelay))
        : undefined;

    if(delay===undefined){
      scheduleCloudProfileSync();
    }else{
      scheduleCloudProfileSync(delay);
    }
  }

}

let cloudSyncReady=false;
let currentAccountUser=null;
let cloudSyncTimer=null;
let cloudSyncBusy=false;
let cloudSyncPending=false;
let cloudSyncDirty=false;
let cloudSyncLastError="";
let cloudSyncLastSuccessAt=0;
let cloudSyncRetryAt=0;
let cloudSyncRetryDelay=0;
let cloudPullTimer=null;
let accountProfileLoadBusy=false;
let lastAccountProfileLoadKey="";
let lastAccountProfileLoadAt=0;
let cloudLastPayloadSignature="";
let cloudLastPullAt=0;
let accountActionBusy=false;
let accountSignupCooldownUntil=0;
let authLastEventKey="";
let authLastEventAt=0;

/*
  Auth의 user_metadata는 게임 저장 전용 DB가 아니므로 너무 자주 쓰면 안 된다.
  로컬 저장은 즉시, 계정 클라우드 저장은 변경을 합쳐서 천천히 한 번만 전송한다.
  이 방식으로 로그인/회원가입용 Auth 요청과 게임 저장 요청이 서로 폭주하지 않게 한다.
*/
const CLOUD_SYNC_MIN_INTERVAL=45000;
const CLOUD_SYNC_DEFAULT_DELAY=5000;
const CLOUD_PULL_INTERVAL=300000;
const CLOUD_VISIBLE_PULL_MIN_INTERVAL=120000;
const CLOUD_SYNC_MAX_BACKOFF=300000;
const ACCOUNT_SIGNUP_COOLDOWN=60000;

/* 같은 브라우저의 여러 탭이 동시에 같은 계정 메타데이터를 쓰는 것을 막는다. */
const CLOUD_SYNC_LEASE_KEY="lastWaveCloudSyncLeaseV51";
const CLOUD_SYNC_TAB_ID=createId();
const CLOUD_SYNC_LEASE_MS=30000;
let cloudLeaseTimer=null;

function readCloudLease(){
  try{
    return JSON.parse(localStorage.getItem(CLOUD_SYNC_LEASE_KEY)||"null");
  }catch(error){
    return null;
  }
}

function acquireCloudLease(){
  if(!currentAccountUser?.id) return false;
  const now=Date.now();
  const current=readCloudLease();
  const sameAccount=current?.userId===currentAccountUser.id;
  const expired=!current||!Number.isFinite(Number(current.expiresAt))||Number(current.expiresAt)<=now;
  const mine=sameAccount&&current?.tabId===CLOUD_SYNC_TAB_ID;

  if(expired||mine||!sameAccount){
    try{
      localStorage.setItem(CLOUD_SYNC_LEASE_KEY,JSON.stringify({
        tabId:CLOUD_SYNC_TAB_ID,
        userId:currentAccountUser.id,
        expiresAt:now+CLOUD_SYNC_LEASE_MS
      }));
      return true;
    }catch(error){
      return true;
    }
  }

  return false;
}

function startCloudLease(){
  clearInterval(cloudLeaseTimer);
  acquireCloudLease();
  cloudLeaseTimer=setInterval(()=>{
    if(currentAccountUser&&document.visibilityState!=="hidden"){
      acquireCloudLease();
    }
  },10000);
}

function releaseCloudLease(){
  clearInterval(cloudLeaseTimer);
  const current=readCloudLease();
  if(current?.tabId===CLOUD_SYNC_TAB_ID){
    try{localStorage.removeItem(CLOUD_SYNC_LEASE_KEY);}catch(error){}
  }
}

/* =========================================================
   Supabase Auth 기반 계정 동기화
========================================================= */

/* 기존 v47 필드명을 유지해야 이전 계정의 클라우드 저장이 사라지지 않는다. */
const CLOUD_PROFILE_FIELD="last_wave_profile_v47";

function cloudProfilePayload(){
  return{
    version:GAME_VERSION,
    nickname:save.nickname,
    prism:Math.max(0,Math.floor(Number(save.prism)||0)),
    credits:Math.max(0,Math.floor(Number(save.credits)||0)),
    relics:Math.max(0,Math.floor(Number(save.relics)||0)),
    talentTokens:Math.max(0,Math.floor(Number(save.talentTokens)||0)),
    achievementsV82:{...(save.achievementsV82||{})},
    v121:save.v121&&typeof save.v121==="object"?{...save.v121}:{},
    weaponMasteryV82:{...(save.weaponMasteryV82||{})},
    jobTalentsV82:{...(save.jobTalentsV82||{})},
    ownedSkinsV82:Array.isArray(save.ownedSkinsV82)?[...new Set(save.ownedSkinsV82)]:["default"],
    selectedSkinV82:save.selectedSkinV82||"default",
    permanentUpgradesV82:{...(save.permanentUpgradesV82||{})},
    selectedDifficultyV82:save.selectedDifficultyV82||"nightmare",
    difficultyBestV82:{...(save.difficultyBestV82||{})},
    bossKillsV82:Math.max(0,Math.floor(Number(save.bossKillsV82)||0)),
    eventsCompletedV82:Math.max(0,Math.floor(Number(save.eventsCompletedV82)||0)),
    profileXp:Math.max(0,Number(save.profileXp)||0),
    bestWave:Math.max(0,Math.floor(Number(save.bestWave)||0)),
    bestScore:Math.max(0,Math.floor(Number(save.bestScore)||0)),
    totalRuns:Math.max(0,Math.floor(Number(save.totalRuns)||0)),
    totalKills:Math.max(0,Math.floor(Number(save.totalKills)||0)),
    prestige:Math.max(0,Math.floor(Number(save.prestige)||0)),
    ownedJobs:Array.isArray(save.ownedJobs)?[...new Set(save.ownedJobs)]:["soldier"],
    selectedJob:save.selectedJob||"soldier",
    unlockedEvolutions:{...(save.unlockedEvolutions||{})},
    weaponMastery:{...(save.weaponMastery||{})},
    ultimateBranches:{...(save.ultimateBranches||{})},
    gender:save.gender==="female"?"female":"male",
    graphicsMode:save.graphicsMode||"normal",
    selectedPet:save.selectedPet||"",
    selectedPets:Array.isArray(save.selectedPets)?[...new Set(save.selectedPets)]:[],
    ownedPets:Array.isArray(save.ownedPets)?[...new Set(save.ownedPets)]:["drone"],
    petDataResetVersion:71,
    soundEnabled:save.soundEnabled!==false,
    bgmVolume:clamp(Number(save.bgmVolume??.34),0,1),
    sfxVolume:clamp(Number(save.sfxVolume??.68),0,1),
    gunVolume:clamp(Number(save.gunVolume??.24),0,1),
    updatedAt:Date.now()
  };
}

function cloudProfileSignature(profile){
  if(!profile||typeof profile!=="object") return "";
  const comparable={...profile};
  delete comparable.updatedAt;
  delete comparable.version;
  try{
    return String(stringHash(JSON.stringify(comparable)));
  }catch(error){
    return "";
  }
}

function applyCloudProfile(profile){
  if(!profile||typeof profile!=="object") return false;
  const allowed=[
    "nickname","prism","credits","relics","talentTokens","achievementsV82","v121","weaponMasteryV82",
    "jobTalentsV82","ownedSkinsV82","selectedSkinV82","permanentUpgradesV82",
    "selectedDifficultyV82","difficultyBestV82","bossKillsV82","eventsCompletedV82",
    "profileXp","bestWave","bestScore","totalRuns","totalKills",
    "prestige","ownedJobs","selectedJob","unlockedEvolutions","weaponMastery",
    "ultimateBranches","gender","graphicsMode","selectedPet","selectedPets","ownedPets","petDataResetVersion",
    "soundEnabled","bgmVolume","sfxVolume","gunVolume"
  ];
  for(const key of allowed){
    if(profile[key]!==undefined) save[key]=JSON.parse(JSON.stringify(profile[key]));
  }
  if(!Array.isArray(save.ownedJobs)||!save.ownedJobs.length) save.ownedJobs=["soldier"];
  if(!save.ownedJobs.includes("soldier")) save.ownedJobs.unshift("soldier");
  /*
    v71 이전 클라우드 프로필이 로그인 직후 로컬의 초기화된 펫 데이터를
    다시 되살리지 않도록 이전 펫 프로필은 기본 상태로 마이그레이션한다.
  */
  if(
    Math.floor(
      Number(
        profile.petDataResetVersion
      ) ||
      0
    )<
    71
  ){
    save.ownedPets=[
      "drone"
    ];

    save.selectedPets=[
      "drone"
    ];

    save.selectedPet=
      "drone";

    save.petDataResetVersion=
      71;
  }

  if(!Array.isArray(save.ownedPets)) save.ownedPets=["drone"];
  if(!save.ownedPets.includes("drone")) save.ownedPets.unshift("drone");

  if(!Array.isArray(save.selectedPets)){
    save.selectedPets=save.selectedPet?[save.selectedPet]:[];
  }

  save.selectedPets=[
    ...new Set(
      save.selectedPets.filter(
        id =>
          typeof id==="string" &&
          save.ownedPets.includes(id)
      )
    )
  ]
    .slice(
      0,
      Math.max(
        2,
        2+
        Math.max(
          0,
          Math.floor(
            Number(
              save.prestige
            ) ||
            0
          )
        )
      )
    );

  if(!save.selectedPets.length){
    save.selectedPets=["drone"];
  }

  save.selectedPet=save.selectedPets[0]||"";
  save.petDataResetVersion=71;

  if(currentAccountUser?.id) save.playerId=currentAccountUser.id;
  save.cloudProfileUpdatedAt=Math.max(0,Number(profile.updatedAt)||Date.now());
  cloudLastPayloadSignature=cloudProfileSignature(profile);
  persist({cloud:false});
  return true;
}

function updateAccountStatus(message,type=""){
  if(!ui.accountStatus) return;
  ui.accountStatus.textContent=message;
  ui.accountStatus.dataset.state=type;
}

function isCloudRateLimitError(error){
  const text=String(error?.message||error||"").toLowerCase();
  const status=Number(error?.status||error?.statusCode||0);
  return status===429||/rate limit|too many requests|429|over_request_rate_limit/.test(text);
}

function friendlyAuthError(error,action="요청"){
  const raw=String(error?.message||error||"알 수 없는 오류");
  const text=raw.toLowerCase();

  if(isNetworkFetchError(error)){
    return `Supabase 서버에 네트워크 연결을 하지 못했습니다. 인터넷 연결, 브라우저의 광고/추적 차단, DNS, Supabase 프로젝트가 일시중지되지 않았는지 확인하세요.`;
  }
  if(isCloudRateLimitError(error)){
    return `요청이 너무 많습니다. 잠시 기다린 뒤 한 번만 다시 시도하세요.`;
  }
  if(/email not confirmed|email_not_confirmed/.test(text)){
    return "이메일 인증이 아직 완료되지 않았습니다. 받은 편지함의 최신 인증 메일을 열어 인증한 뒤 로그인하세요.";
  }
  if(/invalid login credentials|invalid_credentials/.test(text)){
    return "이메일 또는 비밀번호가 올바르지 않습니다.";
  }
  if(/user already registered|already been registered/.test(text)){
    return "이미 만들어진 계정입니다. 새 계정 만들기 대신 로그인하세요.";
  }
  if(/signup is disabled|signups not allowed/.test(text)){
    return "현재 Supabase 프로젝트에서 이메일 회원가입이 비활성화되어 있습니다.";
  }
  return raw;
}

const PRODUCTION_AUTH_REDIRECT_URL="https://2550563-jung.github.io/Last_wave/";

function getAuthRedirectUrl(){
  if(location.protocol!=="http:"&&location.protocol!=="https:") return PRODUCTION_AUTH_REDIRECT_URL;

  if(location.hostname==="2550563-jung.github.io"){
    return PRODUCTION_AUTH_REDIRECT_URL;
  }

  return `${location.origin}${location.pathname}`;
}

async function diagnoseSupabaseConnection(){
  if(!navigator.onLine){
    return{ok:false,message:"기기가 오프라인 상태입니다."};
  }

  try{
    const response=await supabaseFetch(`${SUPABASE_URL}/auth/v1/settings`,{
      method:"GET",
      headers:{
        apikey:SUPABASE_PUBLISHABLE_KEY,
        Accept:"application/json"
      },
      cache:"no-store"
    });

    /* HTTP 오류가 와도 서버까지 도달했다는 뜻이다. */
    return{
      ok:true,
      status:response.status,
      message:`Supabase 서버 연결 가능 · HTTP ${response.status}`
    };
  }catch(error){
    return{
      ok:false,
      message:isNetworkFetchError(error)
        ? "Supabase 주소 자체에 연결할 수 없습니다. 네트워크/DNS/브라우저 차단 또는 프로젝트 상태를 확인하세요."
        : friendlyAuthError(error,"연결 확인")
    };
  }
}

function setAccountButtonsBusy(busy){
  accountActionBusy=Boolean(busy);
  for(const id of [
    "accountSignInButton","accountSignUpButton","accountResendButton",
    "accountConnectionButton","accountSyncButton","accountSignOutButton"
  ]){
    const element=$(id);
    if(element) element.disabled=accountActionBusy;
  }
}

async function runAccountAction(action,callback){
  if(accountActionBusy){
    throw new Error("계정 요청을 처리 중입니다. 잠시만 기다려주세요.");
  }

  setAccountButtonsBusy(true);
  try{
    return await callback();
  }catch(error){
    if(isNetworkFetchError(error)){
      const diagnosis=await diagnoseSupabaseConnection();
      if(!diagnosis.ok){
        throw new Error(`${friendlyAuthError(error,action)} · ${diagnosis.message}`);
      }
    }
    throw new Error(friendlyAuthError(error,action));
  }finally{
    setAccountButtonsBusy(false);
  }
}

function scheduleCloudProfileSync(delay=CLOUD_SYNC_DEFAULT_DELAY){
  if(!cloudSyncReady||!currentAccountUser||!sbClient) return;
  cloudSyncDirty=true;
  clearTimeout(cloudSyncTimer);

  const now=Date.now();
  const minWait=Math.max(0,CLOUD_SYNC_MIN_INTERVAL-(now-cloudSyncLastSuccessAt));
  const retryWait=Math.max(0,cloudSyncRetryAt-now);
  const wait=Math.max(Number(delay)||0,minWait,retryWait);

  cloudSyncTimer=setTimeout(()=>{
    syncCloudProfile().catch(error=>{
      cloudSyncLastError=error?.message||String(error);
      updateAccountStatus(`동기화 지연: ${cloudSyncLastError}`,"error");
    });
  },wait);
}

async function syncCloudProfile(options={}){
  if(!currentAccountUser||!sbClient){
    if(options.throwIfOffline) throw new Error("같은 계정 동기화를 사용하려면 먼저 로그인하세요.");
    return false;
  }

  const now=Date.now();
  if(cloudSyncRetryAt>now){
    const seconds=Math.max(1,Math.ceil((cloudSyncRetryAt-now)/1000));
    const error=new Error(`요청 제한 보호 중입니다. 약 ${seconds}초 후 자동으로 다시 동기화합니다.`);
    if(options.throwIfOffline) throw error;
    scheduleCloudProfileSync(cloudSyncRetryAt-now);
    return false;
  }

  if(!acquireCloudLease()){
    if(options.throwIfOffline){
      throw new Error("같은 기기의 다른 Last Wave 탭이 계정 동기화를 처리 중입니다.");
    }
    scheduleCloudProfileSync(12000);
    return false;
  }

  if(cloudSyncBusy){
    cloudSyncPending=true;
    cloudSyncDirty=true;
    return false;
  }

  const sinceLast=now-cloudSyncLastSuccessAt;
  if(cloudSyncLastSuccessAt&&sinceLast<CLOUD_SYNC_MIN_INTERVAL&&!options.force){
    scheduleCloudProfileSync(CLOUD_SYNC_MIN_INTERVAL-sinceLast);
    return false;
  }

  const payload=cloudProfilePayload();
  const signature=cloudProfileSignature(payload);

  if(signature&&signature===cloudLastPayloadSignature&&!options.force){
    cloudSyncDirty=false;
    return true;
  }

  cloudSyncBusy=true;
  cloudSyncDirty=false;

  try{
    const {data,error}=await sbClient.auth.updateUser({
      data:{[CLOUD_PROFILE_FIELD]:payload}
    });
    if(error) throw error;

    if(data?.user){
      currentAccountUser=data.user;
      save.playerId=data.user.id;
    }

    cloudSyncLastSuccessAt=Date.now();
    cloudSyncRetryAt=0;
    cloudSyncRetryDelay=0;
    cloudLastPayloadSignature=signature;
    save.cloudProfileUpdatedAt=payload.updatedAt;
    persist({cloud:false});
    cloudSyncLastError="";
    updateAccountStatus(`동기화 완료 · ${currentAccountUser.email||"로그인 계정"} · ${new Date(payload.updatedAt).toLocaleTimeString()}`,"ok");
    return true;
  }catch(error){
    cloudSyncDirty=true;
    if(isCloudRateLimitError(error)){
      cloudSyncRetryDelay=cloudSyncRetryDelay
        ? Math.min(CLOUD_SYNC_MAX_BACKOFF,cloudSyncRetryDelay*2)
        : 30000;
      cloudSyncRetryAt=Date.now()+cloudSyncRetryDelay;
      const seconds=Math.ceil(cloudSyncRetryDelay/1000);
      const friendly=new Error(`요청이 너무 많아 ${seconds}초 동안 자동 동기화를 멈춘 뒤 다시 시도합니다.`);
      cloudSyncLastError=friendly.message;
      updateAccountStatus(`동기화 지연: ${friendly.message}`,"error");
      scheduleCloudProfileSync(cloudSyncRetryDelay);
      if(options.throwIfOffline) throw friendly;
      return false;
    }

    if(isNetworkFetchError(error)){
      cloudSyncRetryDelay=cloudSyncRetryDelay
        ? Math.min(CLOUD_SYNC_MAX_BACKOFF,Math.max(30000,cloudSyncRetryDelay*2))
        : 30000;
      cloudSyncRetryAt=Date.now()+cloudSyncRetryDelay;
      const friendly=new Error("Supabase 네트워크 연결이 끊겨 로컬에는 저장했고, 연결이 돌아오면 자동 재시도합니다.");
      cloudSyncLastError=friendly.message;
      updateAccountStatus(`동기화 지연: ${friendly.message}`,"error");
      scheduleCloudProfileSync(cloudSyncRetryDelay);
      if(options.throwIfOffline) throw friendly;
      return false;
    }

    cloudSyncLastError=error?.message||String(error);
    throw error;
  }finally{
    cloudSyncBusy=false;
    if(cloudSyncPending||cloudSyncDirty){
      cloudSyncPending=false;
      scheduleCloudProfileSync();
    }
  }
}

async function loadAccountProfile(user){
  const nextUser=user||null;
  if(!nextUser){
    currentAccountUser=null;
    cloudSyncReady=false;
    releaseCloudLease();
    save.playerId=save.localPlayerId;
    persist({cloud:false});
    updateAccountStatus("로그인하지 않음 · 이 기기에만 저장 중","offline");
    return;
  }

  const loadKey=String(nextUser.id||"");
  const now=Date.now();
  if(accountProfileLoadBusy) return;
  if(cloudSyncReady&&currentAccountUser?.id===nextUser.id&&lastAccountProfileLoadKey===loadKey&&now-lastAccountProfileLoadAt<2500){
    currentAccountUser=nextUser;
    return;
  }

  accountProfileLoadBusy=true;
  lastAccountProfileLoadKey=loadKey;
  lastAccountProfileLoadAt=now;

  try{
    currentAccountUser=nextUser;
    save.playerId=currentAccountUser.id;
    startCloudLease();

    const remote=currentAccountUser.user_metadata?.[CLOUD_PROFILE_FIELD];
    const hasRemote=Boolean(remote&&typeof remote==="object");

    if(hasRemote){
      applyCloudProfile(remote);
      cloudSyncLastSuccessAt=Date.now();
      updateAccountStatus(`계정 데이터 불러옴 · ${currentAccountUser.email||"로그인 계정"}`,"ok");
    }else{
      persist({cloud:false});
      cloudLastPayloadSignature="";
      updateAccountStatus("이 계정의 첫 게임 데이터를 준비했습니다. 잠시 후 자동 저장됩니다.","syncing");
    }

    cloudSyncReady=true;
    startCloudPullLoop();
    if(document.activeElement!==ui.nicknameInput){ui.nicknameInput.value=save.nickname||"";}
    ui.nicknameHud.textContent=save.nickname||"SURVIVOR";
    ui.genderSelect.value=save.gender||"male";
    applyGraphicsMode(save.graphicsMode||"ultra");
    renderPetSelect();
    renderJobs();
    refreshProfileSummary();
    syncAudioSettingsUI();

    /* 첫 계정 데이터 생성도 로그인 직후 Auth 요청과 겹치지 않게 지연한다. */
    if(!hasRemote) scheduleCloudProfileSync(8000);
  }finally{
    accountProfileLoadBusy=false;
  }
}

async function pullCloudProfile(options={}){
  if(!currentAccountUser||!sbClient||cloudSyncBusy) return false;
  if(cloudSyncRetryAt>Date.now()) return false;
  if(!acquireCloudLease()) return false;

  const now=Date.now();
  if(!options.force&&now-cloudLastPullAt<CLOUD_VISIBLE_PULL_MIN_INTERVAL) return false;
  cloudLastPullAt=now;

  const {data,error}=await sbClient.auth.getUser();
  if(error){
    if(isCloudRateLimitError(error)){
      cloudSyncRetryDelay=cloudSyncRetryDelay
        ? Math.min(CLOUD_SYNC_MAX_BACKOFF,cloudSyncRetryDelay*2)
        : 30000;
      cloudSyncRetryAt=Date.now()+cloudSyncRetryDelay;
      updateAccountStatus(`동기화 지연: 요청 제한 보호 중 · ${Math.ceil(cloudSyncRetryDelay/1000)}초 후 재시도`,"error");
      return false;
    }
    if(isNetworkFetchError(error)){
      updateAccountStatus("클라우드 확인 지연 · 현재는 로컬 저장을 유지합니다.","error");
      return false;
    }
    throw error;
  }
  if(!data?.user) return false;

  currentAccountUser=data.user;
  const remote=data.user.user_metadata?.[CLOUD_PROFILE_FIELD];
  const remoteUpdated=Math.max(0,Number(remote?.updatedAt)||0);
  const localSynced=Math.max(0,Number(save.cloudProfileUpdatedAt)||0);

  if(remote&&remoteUpdated>localSynced){
    applyCloudProfile(remote);
    if(document.activeElement!==ui.nicknameInput){ui.nicknameInput.value=save.nickname||"";}
    ui.nicknameHud.textContent=save.nickname||"SURVIVOR";
    ui.genderSelect.value=save.gender||"male";
    applyGraphicsMode(save.graphicsMode||"ultra");
    renderPetSelect();
    renderJobs();
    refreshProfileSummary();
    syncAudioSettingsUI();
    updateAccountStatus(`다른 기기의 최신 진행도를 동기화했습니다. · ${new Date(remoteUpdated).toLocaleTimeString()}`,"ok");
    return true;
  }

  return false;
}

function startCloudPullLoop(){
  clearInterval(cloudPullTimer);
  cloudPullTimer=setInterval(()=>{
    if(document.visibilityState!=="hidden"&&Date.now()>=cloudSyncRetryAt){
      pullCloudProfile().catch(error=>console.warn("클라우드 진행도 확인 오류",error));
    }
  },CLOUD_PULL_INTERVAL);
}

async function accountSignIn(){
  return runAccountAction("로그인",async()=>{
    requireOnline();
    const email=String(ui.accountEmailInput?.value||"").trim();
    const password=String(ui.accountPasswordInput?.value||"");
    if(!email||!password) throw new Error("이메일과 비밀번호를 입력하세요.");
    updateAccountStatus("로그인 중...","syncing");
    const {data,error}=await sbClient.auth.signInWithPassword({email,password});
    if(error) throw error;
    if(!data?.user) throw new Error("로그인 응답에서 사용자 정보를 받지 못했습니다.");
    await loadAccountProfile(data.user);
    updateAccountStatus(`로그인 완료 · ${data.user.email||email}`,"ok");
    return true;
  });
}

async function accountSignUp(){
  return runAccountAction("계정 생성",async()=>{
    requireOnline();
    const now=Date.now();
    if(accountSignupCooldownUntil>now){
      throw new Error(`계정 생성 버튼 연속 요청을 막고 있습니다. ${Math.ceil((accountSignupCooldownUntil-now)/1000)}초 후 다시 시도하세요.`);
    }

    const email=String(ui.accountEmailInput?.value||"").trim();
    const password=String(ui.accountPasswordInput?.value||"");
    if(!email||password.length<6) throw new Error("이메일과 6자 이상의 비밀번호를 입력하세요.");

    updateAccountStatus("계정 생성 요청 중... 버튼을 반복해서 누르지 마세요.","syncing");
    const emailRedirectTo=getAuthRedirectUrl();
    const {data,error}=await sbClient.auth.signUp({
      email,
      password,
      options:{emailRedirectTo}
    });

    accountSignupCooldownUntil=Date.now()+ACCOUNT_SIGNUP_COOLDOWN;
    if(error) throw error;

    if(data?.user){
      if(data.session){
        await loadAccountProfile(data.user);
        updateAccountStatus(`계정 생성 및 로그인 완료 · ${email}`,"ok");
      }else{
        currentAccountUser=null;
        cloudSyncReady=false;
        releaseCloudLease();
        save.playerId=save.localPlayerId;
        persist({cloud:false});
        updateAccountStatus(`계정 생성 요청 완료 · ${email}로 온 최신 인증 메일을 열어주세요. 인증 후 ${PRODUCTION_AUTH_REDIRECT_URL} 로 돌아옵니다.`,"ok");
      }
    }

    return true;
  });
}

async function accountResendConfirmation(){
  return runAccountAction("인증 메일 재전송",async()=>{
    requireOnline();
    const now=Date.now();
    if(accountSignupCooldownUntil>now){
      throw new Error(`이메일 발송 제한 보호 중입니다. ${Math.ceil((accountSignupCooldownUntil-now)/1000)}초 후 다시 시도하세요.`);
    }

    const email=String(ui.accountEmailInput?.value||"").trim();
    if(!email) throw new Error("인증 메일을 받을 이메일을 입력하세요.");

    updateAccountStatus("인증 메일 재전송 중...","syncing");
    const {error}=await sbClient.auth.resend({
      type:"signup",
      email,
      options:{emailRedirectTo:getAuthRedirectUrl()}
    });
    accountSignupCooldownUntil=Date.now()+ACCOUNT_SIGNUP_COOLDOWN;
    if(error) throw error;
    updateAccountStatus(`인증 메일을 다시 보냈습니다 · ${email}`,"ok");
    return true;
  });
}

async function accountConnectionCheck(){
  return runAccountAction("연결 확인",async()=>{
    updateAccountStatus("Supabase 연결 상태 확인 중...","syncing");
    const result=await diagnoseSupabaseConnection();
    if(!result.ok) throw new Error(result.message);
    updateAccountStatus(`${result.message} · 계정 API에 접근할 수 있습니다.`,"ok");
    return true;
  });
}

async function accountSignOut(){
  return runAccountAction("로그아웃",async()=>{
    if(sbClient){
      const {error}=await sbClient.auth.signOut({scope:"local"});
      if(error) throw error;
    }
    currentAccountUser=null;
    cloudSyncReady=false;
    clearInterval(cloudPullTimer);
    clearTimeout(cloudSyncTimer);
    releaseCloudLease();
    save.playerId=save.localPlayerId;
    persist({cloud:false});
    updateAccountStatus("로그아웃 완료 · 이 기기에만 저장 중","offline");
    return true;
  });
}

function authRedirectErrorMessage(){
  const query=new URLSearchParams(location.search);
  const hash=new URLSearchParams(location.hash.replace(/^#/,""));
  return query.get("error_description")||hash.get("error_description")||query.get("error")||hash.get("error")||"";
}

function cleanAuthRedirectUrl(){
  const hasAuthParams=/access_token|refresh_token|error_description|error=|code=/.test(`${location.search}${location.hash}`);
  if(!hasAuthParams) return;
  try{
    history.replaceState({},document.title,location.pathname||"/");
  }catch(error){}
}

async function initializeAccountSync(){
  if(!sbClient){
    updateAccountStatus("Supabase 라이브러리를 불러오지 못해 계정 기능을 사용할 수 없습니다. 페이지를 새로고침하거나 네트워크 차단을 확인하세요.","error");
    return;
  }

  const redirectError=authRedirectErrorMessage();
  if(redirectError){
    updateAccountStatus(`이메일 인증 처리 오류: ${decodeURIComponent(redirectError)}`,"error");
  }

  sbClient.auth.onAuthStateChange((event,session)=>{
    const userId=session?.user?.id||"";
    const key=`${event}:${userId}`;
    const now=Date.now();
    if(key===authLastEventKey&&now-authLastEventAt<1200) return;
    authLastEventKey=key;
    authLastEventAt=now;

    setTimeout(()=>{
      if(event==="SIGNED_IN"||event==="INITIAL_SESSION"){
        if(session?.user){
          loadAccountProfile(session.user)
            .then(()=>cleanAuthRedirectUrl())
            .catch(error=>updateAccountStatus(`계정 동기화 오류: ${friendlyAuthError(error,"계정 데이터 불러오기")}`,"error"));
        }
        return;
      }

      if(event==="TOKEN_REFRESHED"&&session?.user){
        currentAccountUser=session.user;
        return;
      }

      if(event==="USER_UPDATED"&&session?.user){
        currentAccountUser=session.user;
        const remote=session.user.user_metadata?.[CLOUD_PROFILE_FIELD];
        const remoteUpdated=Math.max(0,Number(remote?.updatedAt)||0);
        if(remote&&remoteUpdated>Math.max(0,Number(save.cloudProfileUpdatedAt)||0)){
          applyCloudProfile(remote);
          refreshProfileSummary();
          renderPetSelect();
          renderJobs();
        }
        return;
      }

      if(event==="SIGNED_OUT"){
        currentAccountUser=null;
        cloudSyncReady=false;
        clearInterval(cloudPullTimer);
        clearTimeout(cloudSyncTimer);
        releaseCloudLease();
        save.playerId=save.localPlayerId;
        persist({cloud:false});
        updateAccountStatus("로그아웃됨 · 이 기기에만 저장 중","offline");
      }
    },0);
  });

  const {data,error}=await sbClient.auth.getSession();
  if(error){
    updateAccountStatus(`저장된 로그인 확인 실패: ${friendlyAuthError(error,"로그인 상태 확인")}`,"error");
    return;
  }

  if(data?.session?.user){
    await loadAccountProfile(data.session.user);
    cleanAuthRedirectUrl();
  }else if(!redirectError){
    currentAccountUser=null;
    cloudSyncReady=false;
    save.playerId=save.localPlayerId;
    persist({cloud:false});
    updateAccountStatus("로그인하지 않음 · 이 기기에만 저장 중","offline");
  }
}

document.addEventListener("visibilitychange",()=>{
  if(
    document.visibilityState==="visible"&&
    currentAccountUser&&
    Date.now()>=cloudSyncRetryAt&&
    Date.now()-cloudLastPullAt>=CLOUD_VISIBLE_PULL_MIN_INTERVAL
  ){
    pullCloudProfile().catch(error=>console.warn("복귀 동기화 오류",error));
  }

  /*
    모바일 브라우저가 백그라운드에서 WebSocket을 정리한 뒤
    다시 돌아오는 경우 즉시 heartbeat/ping을 보내고,
    오래된 연결이면 자동 복구한다.
  */
  if(
    document.visibilityState==="visible" &&
    multiplayer?.active
  ){
    multiplayer.heartbeatTimer=0;
    multiplayer.pingTimer=0;

    const now=
      performance.now();

    if(
      multiplayer.lastPacketAt &&
      now-multiplayer.lastPacketAt>
        MULTI_PACKET_TIMEOUT &&
      !multiplayer.reconnecting
    ){
      scheduleRealtimeReconnect(
        "화면 복귀 후 연결 상태 복구"
      );
    }
  }
});

addEventListener(
  "online",
  () => {

    if(
      multiplayer?.active
    ){
      multiplayer.heartbeatTimer=0;
      multiplayer.pingTimer=0;

      if(
        multiplayer.connectionState==="오프라인" ||
        multiplayer.lastReconnectReason
      ){
        scheduleRealtimeReconnect(
          multiplayer.lastReconnectReason ||
          "인터넷 연결 복구"
        );
      }
    }

  }
);

addEventListener("pagehide",()=>{
  releaseCloudLease();
});

/* =========================================================
   영구 플레이어 레벨
========================================================= */

const PROFILE_POINTS_PER_LEVEL=150;
const PROFILE_POINTS_PER_RUN=25;

function getPrestigeBonuses(
  source=save
){

  const prestige=
    Math.max(
      0,
      Math.floor(
        Number(
          source?.prestige
        ) ||
        0
      )
    );

  return{
    prestige,

    xpMultiplier:
      1+
      prestige*
      .15,

    petSlots:
      2+
      prestige,

    maxHpMultiplier:
      1+
      prestige*
      .05,

    damageMultiplier:
      1+
      prestige*
      .03,

    speedMultiplier:
      1+
      prestige*
      .015,

    startMoney:
      350+
      prestige*
      150,

    startShield:
      prestige*
      6,

    prismMultiplier:
      1+
      prestige*
      .10,

    upgradeBonus:
      Math.min(
        .20,
        prestige*
        .01
      ),

    startEvolutionCores:
      Math.floor(
        prestige/
        2
      )
  };

}

function getPrestigeXpMultiplier(source=save){
  return getPrestigeBonuses(source).xpMultiplier;
}

function getProfileStats(source=save){
  const runs=Math.max(0,Math.floor(Number(source?.totalRuns)||0));
  const kills=Math.max(0,Math.floor(Number(source?.totalKills)||0));
  const points=Math.max(0,Number(source?.profileXp)||0);
  const level=1+Math.floor(points/PROFILE_POINTS_PER_LEVEL);
  const current=points%PROFILE_POINTS_PER_LEVEL;
  return{runs,kills,points,level,current,needed:PROFILE_POINTS_PER_LEVEL,progress:current/PROFILE_POINTS_PER_LEVEL,xpMultiplier:getPrestigeXpMultiplier(source)};
}

function prestigeRequirements(){
  /*
    v77: 환생 조건은 언제나 프로필 레벨 50 하나만 요구한다.
  */
  return{
    level:50,
    jobs:0,
    cost:0
  };
}

function canPrestige(){
  const profile=getProfileStats();
  return profile.level>=50;
}

function refreshProfileSummary(){
  const profile=getProfileStats();
  if(ui.profileLevelText) ui.profileLevelText.textContent=`LV. ${profile.level}`;
  if(ui.profileRunsText) ui.profileRunsText.textContent=formatNumber(profile.runs);
  if(ui.profileKillsText) ui.profileKillsText.textContent=formatNumber(profile.kills);
  if(ui.profileBestText) ui.profileBestText.textContent=`W${save.bestWave||0} · ${formatNumber(save.bestScore||0)}점`;
  if(ui.profilePrismText){const amount=ui.profilePrismText.querySelector("span");if(amount) amount.textContent=formatNumber(save.prism||0);}
  if(ui.profilePrestigeText){
    const bonuses=getPrestigeBonuses();
    ui.profilePrestigeText.textContent=
      `★ ${bonuses.prestige} · XP ×${bonuses.xpMultiplier.toFixed(2)} · 펫 ${bonuses.petSlots}칸`;
  }
  if(ui.profileProgressFill){
    ui.profileProgressFill.style.width=`${clamp(profile.progress*100,0,100)}%`;
    if(ui.profileProgressFill.parentElement) ui.profileProgressFill.parentElement.title=`LV.${profile.level} → LV.${profile.level+1} · ${Math.floor(profile.current)}/${profile.needed} XP · 환생 배율 ×${profile.xpMultiplier.toFixed(2)}`;
  }
}

function syncPersistentRunKills(options={}){
  if(!player) return;
  const currentKills=Math.max(0,Math.floor(Number(player.kills)||0));
  const delta=Math.max(0,currentKills-profileKillsCreditedThisRun);
  if(delta>0){
    save.totalKills=Math.max(0,Math.floor(Number(save.totalKills)||0))+delta;
    save.profileXp=Math.max(0,Number(save.profileXp)||0)+delta*getPrestigeXpMultiplier();
    profileKillsCreditedThisRun=currentKills;
  }
  if(options.persistNow){persist();refreshProfileSummary();}
}

/* =========================================================
   오디오 · 절차적 BGM / 효과음

   외부 음원 파일 없이 Web Audio API로 생성한다.
   브라우저 자동재생 정책 때문에 첫 클릭/터치/키 입력 뒤 시작된다.
========================================================= */

const audioSystem={
  ctx:null,
  master:null,
  music:null,
  sfx:null,
  gun:null,
  noiseBuffer:null,
  unlocked:false,
  bgmTimer:null,
  bgmStep:0,
  theme:"menu",
  lastPlay:new Map(),
  activeVoices:0,
  maxVoices:navigator.maxTouchPoints>0 ? 24 : 42
};

function initAudio(){
  if(audioSystem.ctx) return audioSystem.ctx;

  const AudioCtx=
    window.AudioContext ||
    window.webkitAudioContext;

  if(!AudioCtx) return null;

  const ctx=new AudioCtx();
  const master=ctx.createGain();
  const music=ctx.createGain();
  const sfx=ctx.createGain();
  const gun=ctx.createGain();

  master.gain.value=1;
  music.gain.value=.34;
  sfx.gain.value=.68;
  gun.gain.value=.14;

  music.connect(master);
  sfx.connect(master);
  gun.connect(master);
  master.connect(ctx.destination);

  const buffer=ctx.createBuffer(
    1,
    Math.floor(ctx.sampleRate*.8),
    ctx.sampleRate
  );
  const data=buffer.getChannelData(0);
  for(let i=0;i<data.length;i++){
    data[i]=Math.random()*2-1;
  }

  audioSystem.ctx=ctx;
  audioSystem.master=master;
  audioSystem.music=music;
  audioSystem.sfx=sfx;
  audioSystem.gun=gun;
  audioSystem.noiseBuffer=buffer;

  updateAudioVolumes();

  return ctx;
}

function updateAudioVolumes(){
  const ctx=audioSystem.ctx;
  if(!ctx) return;

  const enabled=save.soundEnabled!==false;
  const bgm=clamp(Number(save.bgmVolume ?? .34),0,1);
  const sfx=clamp(Number(save.sfxVolume ?? .68),0,1);
  const gunVolume=clamp(Number(save.gunVolume ?? .24),0,1);

  audioSystem.master.gain.setTargetAtTime(
    enabled ? 1 : 0,
    ctx.currentTime,
    .02
  );

  audioSystem.music.gain.setTargetAtTime(
    bgm,
    ctx.currentTime,
    .03
  );

  audioSystem.sfx.gain.setTargetAtTime(
    sfx,
    ctx.currentTime,
    .02
  );

  /*
    총소리는 별도 슬라이더로 조절한다.
    기본값은 24%로, 다른 효과음보다 부담이 적도록 설정되어 있다.
  */
  audioSystem.gun.gain.setTargetAtTime(
    gunVolume,
    ctx.currentTime,
    .02
  );
}

function unlockAudio(){
  if(save.soundEnabled===false) return;

  const ctx=initAudio();
  if(!ctx) return;

  if(ctx.state==="suspended"){
    ctx.resume().catch(()=>{});
  }

  audioSystem.unlocked=true;
  startBgm();
}

function audioRateLimit(key,gap=.04){
  const now=performance.now();
  const last=audioSystem.lastPlay.get(key) || 0;

  if(now-last<gap*1000){
    return false;
  }

  audioSystem.lastPlay.set(key,now);
  return true;
}

function audioTone({
  frequency=440,
  endFrequency=null,
  duration=.12,
  volume=.05,
  type="sine",
  destination="sfx",
  attack=.004,
  release=.08,
  detune=0
}={}){
  const ctx=audioSystem.ctx;
  if(!ctx || !audioSystem.unlocked || save.soundEnabled===false) return;
  if(audioSystem.activeVoices>=audioSystem.maxVoices) return;

  const dest=audioSystem[destination] || audioSystem.sfx;
  const osc=ctx.createOscillator();
  const gain=ctx.createGain();
  const now=ctx.currentTime;

  audioSystem.activeVoices++;

  osc.type=type;
  osc.frequency.setValueAtTime(Math.max(20,frequency),now);
  osc.detune.setValueAtTime(detune,now);

  if(endFrequency){
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20,endFrequency),
      now+duration
    );
  }

  gain.gain.setValueAtTime(.0001,now);
  gain.gain.exponentialRampToValueAtTime(
    Math.max(.0001,volume),
    now+attack
  );
  gain.gain.exponentialRampToValueAtTime(
    .0001,
    now+Math.max(attack+.01,duration+release)
  );

  osc.connect(gain);
  gain.connect(dest);
  osc.start(now);
  osc.stop(now+duration+release+.03);
  osc.onended=()=>{
    audioSystem.activeVoices=Math.max(0,audioSystem.activeVoices-1);
    try{osc.disconnect();gain.disconnect();}catch(error){}
  };
}

function audioNoise({
  duration=.12,
  volume=.04,
  destination="sfx",
  highpass=100,
  lowpass=12000,
  playbackRate=1
}={}){
  const ctx=audioSystem.ctx;
  if(!ctx || !audioSystem.unlocked || save.soundEnabled===false) return;
  if(audioSystem.activeVoices>=audioSystem.maxVoices) return;

  const dest=audioSystem[destination] || audioSystem.sfx;
  const src=ctx.createBufferSource();
  const hp=ctx.createBiquadFilter();
  const lp=ctx.createBiquadFilter();
  const gain=ctx.createGain();
  const now=ctx.currentTime;

  audioSystem.activeVoices++;

  src.buffer=audioSystem.noiseBuffer;
  src.playbackRate.value=playbackRate;
  hp.type="highpass";
  hp.frequency.value=highpass;
  lp.type="lowpass";
  lp.frequency.value=lowpass;

  gain.gain.setValueAtTime(Math.max(.0001,volume),now);
  gain.gain.exponentialRampToValueAtTime(.0001,now+duration);

  src.connect(hp);
  hp.connect(lp);
  lp.connect(gain);
  gain.connect(dest);
  src.start(now);
  src.stop(now+duration+.03);
  src.onended=()=>{
    audioSystem.activeVoices=Math.max(0,audioSystem.activeVoices-1);
    try{src.disconnect();hp.disconnect();lp.disconnect();gain.disconnect();}catch(error){}
  };
}

function playGunSound(id){
  if(!audioRateLimit(`gun:${id}`,id==="minigun"?.045:.025)) return;

  const profile={
    pistol:[210,105,.055,.036],
    revolver:[165,58,.095,.052],
    machinePistol:[275,150,.035,.022],
    smg:[235,120,.045,.026],
    shotgun:[155,62,.11,.052],
    doubleBarrel:[120,38,.16,.064],
    autoShotgun:[175,62,.085,.046],
    carbine:[270,112,.055,.031],
    rifle:[250,105,.06,.034],
    burst:[245,100,.065,.035],
    lmg:[230,88,.052,.03],
    dmr:[190,72,.09,.042],
    crossbow:[420,170,.045,.018],
    sniper:[135,44,.16,.055],
    minigun:[280,150,.035,.022],
    grenadeLauncher:[105,34,.18,.055],
    tesla:[720,180,.11,.034],
    plasma:[510,95,.16,.045],
    laserRifle:[920,260,.065,.028],
    gaussRifle:[760,55,.2,.052],
    launcher:[115,38,.2,.055],
    swarmSmg:[320,125,.04,.026],
    railgun:[880,80,.22,.05],
    catastrophe:[95,28,.24,.058],
    thunderstorm:[650,140,.13,.038],
    infernoCycler:[180,55,.12,.05],
    voidLance:[980,48,.24,.055],
    stormReaper:[700,125,.055,.031],
    solarFlare:[1120,190,.11,.04],
    aegisBreaker:[820,42,.26,.058],
    hellstorm:[82,24,.28,.065],
    rainbowCopy:[760,110,.12,.035],
    rainbow:[980,120,.1,.03]
  }[id] || [230,110,.055,.03];

  const [start,end,duration,volume]=profile;

  audioTone({
    frequency:start,
    endFrequency:end,
    duration,
    volume,
    type:["tesla","thunderstorm","stormReaper","laserRifle","solarFlare"].includes(id)?"sawtooth":"square",
    destination:"gun",
    release:.04
  });

  if(["shotgun","doubleBarrel","autoShotgun","sniper","grenadeLauncher","gaussRifle","launcher","catastrophe","infernoCycler","voidLance","aegisBreaker","hellstorm"].includes(id)){
    audioNoise({
      duration:duration*.9,
      volume:volume*.7,
      destination:"gun",
      highpass:60,
      lowpass:2400,
      playbackRate:.75
    });
  }
}

function playSfx(name,detail={}){
  if(!audioSystem.unlocked || save.soundEnabled===false) return;

  switch(name){
    case "hit":
      if(!audioRateLimit("hit",.035)) return;
      audioTone({frequency:420,endFrequency:190,duration:.045,volume:.026,type:"triangle"});
      break;

    case "crit":
      if(!audioRateLimit("crit",.09)) return;
      audioTone({frequency:980,endFrequency:420,duration:.09,volume:.06,type:"triangle"});
      audioTone({frequency:1500,endFrequency:760,duration:.06,volume:.025,type:"sine"});
      break;

    case "kill":
      if(!audioRateLimit("kill",.07)) return;
      audioTone({frequency:160,endFrequency:70,duration:.1,volume:.04,type:"triangle"});
      break;

    case "bossKill":
      audioTone({frequency:180,endFrequency:44,duration:.48,volume:.11,type:"sawtooth",release:.25});
      audioTone({frequency:360,endFrequency:90,duration:.38,volume:.06,type:"triangle",release:.25});
      audioNoise({duration:.42,volume:.075,highpass:40,lowpass:1800,playbackRate:.7});
      break;

    case "explosion":{
      if(!audioRateLimit("explosion",.055)) return;
      const size=clamp((detail.radius||80)/180,.35,1);
      audioTone({frequency:105,endFrequency:28,duration:.18*size+.08,volume:.085*size,type:"sine",release:.14});
      audioNoise({duration:.22*size+.08,volume:.065*size,highpass:35,lowpass:2400,playbackRate:.65});
      break;
    }

    case "burn":
      if(!audioRateLimit("burn",.18)) return;
      audioNoise({duration:.16,volume:.032,highpass:900,lowpass:6500,playbackRate:1.35});
      break;

    case "melee":
      audioNoise({duration:.12,volume:.055,highpass:650,lowpass:7200,playbackRate:1.6});
      audioTone({frequency:520,endFrequency:120,duration:.12,volume:.045,type:"sawtooth"});
      break;

    case "meleeHit":
      if(!audioRateLimit("meleeHit",.08)) return;
      audioTone({frequency:170,endFrequency:70,duration:.09,volume:.065,type:"triangle"});
      audioNoise({duration:.08,volume:.04,highpass:120,lowpass:1800,playbackRate:.8});
      break;

    case "hurt":
      if(!audioRateLimit("hurt",.22)) return;
      audioTone({frequency:120,endFrequency:62,duration:.18,volume:.075,type:"sawtooth"});
      break;

    case "dash":
      audioNoise({duration:.16,volume:.045,highpass:800,lowpass:9000,playbackRate:1.7});
      audioTone({frequency:210,endFrequency:680,duration:.14,volume:.035,type:"sine"});
      break;

    case "ultimate":
      audioTone({frequency:110,endFrequency:440,duration:.36,volume:.09,type:"sawtooth",release:.18});
      audioTone({frequency:220,endFrequency:880,duration:.42,volume:.06,type:"triangle",release:.2});
      break;

    case "waveStart":
      audioTone({frequency:220,endFrequency:440,duration:.14,volume:.055,type:"triangle"});
      audioTone({frequency:330,endFrequency:660,duration:.17,volume:.04,type:"sine"});
      break;

    case "waveComplete":
      audioTone({frequency:392,endFrequency:523,duration:.16,volume:.055,type:"triangle"});
      setTimeout(()=>audioTone({frequency:523,endFrequency:784,duration:.18,volume:.05,type:"triangle"}),90);
      break;

    case "bossSpawn":
      audioTone({frequency:95,endFrequency:45,duration:.55,volume:.11,type:"sawtooth",release:.2});
      audioNoise({duration:.35,volume:.055,highpass:40,lowpass:1300,playbackRate:.65});
      break;

    case "bossShot":
      if(!audioRateLimit("bossShot",.2)) return;
      audioTone({frequency:135,endFrequency:65,duration:.16,volume:.05,type:"square"});
      break;

    case "bossSkill":
      audioTone({frequency:70,endFrequency:32,duration:.48,volume:.1,type:"sine",release:.18});
      audioNoise({duration:.3,volume:.05,highpass:80,lowpass:1700,playbackRate:.75});
      break;

    case "buy":
      audioTone({frequency:640,endFrequency:980,duration:.09,volume:.045,type:"sine"});
      break;

    case "upgradeSuccess":
      audioTone({frequency:520,endFrequency:1040,duration:.18,volume:.06,type:"triangle"});
      break;

    case "upgradeFail":
      audioTone({frequency:260,endFrequency:120,duration:.18,volume:.05,type:"triangle"});
      break;

    case "levelUp":
      audioTone({frequency:440,endFrequency:880,duration:.2,volume:.055,type:"sine"});
      setTimeout(()=>audioTone({frequency:660,endFrequency:1320,duration:.22,volume:.04,type:"sine"}),90);
      break;

    case "ui":
      if(!audioRateLimit("ui",.045)) return;
      audioTone({frequency:560,endFrequency:710,duration:.035,volume:.018,type:"sine"});
      break;

    case "fusion":
      audioTone({frequency:180,endFrequency:920,duration:.42,volume:.07,type:"sawtooth",release:.16});
      audioTone({frequency:360,endFrequency:1440,duration:.48,volume:.035,type:"triangle",release:.2});
      break;

    case "evolve":
      audioTone({frequency:330,endFrequency:990,duration:.3,volume:.06,type:"triangle"});
      setTimeout(()=>audioTone({frequency:660,endFrequency:1320,duration:.34,volume:.045,type:"sine"}),100);
      break;

    case "heal":
      if(!audioRateLimit("heal",.35)) return;
      audioTone({frequency:520,endFrequency:760,duration:.12,volume:.025,type:"sine"});
      break;
  }
}

function currentBgmTheme(){
  if(state==="menu") return "menu";
  if(currentBoss && !currentBoss.dead) return "boss";
  if(timeOfDay==="night") return "night";
  return "survival";
}

function startBgm(){
  if(audioSystem.bgmTimer || !audioSystem.ctx) return;

  const tick=()=>{
    if(!audioSystem.unlocked || save.soundEnabled===false) return;

    const theme=currentBgmTheme();
    audioSystem.theme=theme;

    const step=audioSystem.bgmStep++%32;

    const themes={
      menu:{root:110,notes:[0,7,12,14,12,7,5,7],beat:4,bass:55,pad:[0,7]},
      survival:{root:82.41,notes:[0,3,7,10,7,3,5,10],beat:2,bass:41.2,pad:[0,7]},
      night:{root:73.42,notes:[0,5,7,12,10,7,5,3],beat:4,bass:36.7,pad:[0,5]},
      boss:{root:65.41,notes:[0,1,6,1,0,8,6,1],beat:2,bass:32.7,pad:[0,6]}
    };

    const cfg=themes[theme];

    // 메인 아르페지오
    if(step%cfg.beat===0){
      const semitone=cfg.notes[(step/cfg.beat)%cfg.notes.length|0];
      const freq=cfg.root*Math.pow(2,semitone/12);
      audioTone({
        frequency:freq,
        endFrequency:freq*.997,
        duration:theme==="boss"?.22:.36,
        volume:theme==="boss"?.032:.021,
        type:theme==="night"?"sine":"triangle",
        destination:"music",
        release:.3
      });
    }

    // 저역 펄스
    if(step%8===0){
      const bass=cfg.bass*(theme==="boss"?1:.98);
      audioTone({
        frequency:bass,
        endFrequency:bass*.92,
        duration:theme==="boss"?.34:.48,
        volume:theme==="boss"?.034:.018,
        type:"sine",
        destination:"music",
        release:.25
      });
    }

    // 느린 배경 화음
    if(step%16===0 && audioSystem.activeVoices<audioSystem.maxVoices-3){
      for(const interval of cfg.pad){
        const freq=cfg.root*.5*Math.pow(2,interval/12);
        audioTone({
          frequency:freq,
          endFrequency:freq*1.002,
          duration:1.3,
          volume:theme==="boss"?.011:.008,
          type:"sine",
          destination:"music",
          attack:.12,
          release:.65,
          detune:interval===0?-4:4
        });
      }
    }

    // 가벼운 리듬 노이즈
    if((theme==="survival" || theme==="boss") && step%4===2){
      audioNoise({
        duration:theme==="boss"?.06:.035,
        volume:theme==="boss"?.009:.0045,
        destination:"music",
        highpass:theme==="boss"?1800:4200,
        lowpass:9000,
        playbackRate:1.45
      });
    }

    if(theme==="boss" && step%8===6){
      audioTone({frequency:52,endFrequency:32,duration:.16,volume:.028,type:"sawtooth",destination:"music",release:.08});
    }

    // 비가 올 때 아주 약한 고역 노이즈로 공간감을 추가한다.
    if((weather==="rain" || weather==="heavyRain") && step%8===4){
      audioNoise({
        duration:.18,
        volume:weather==="heavyRain"?.0035:.002,
        destination:"music",
        highpass:5000,
        lowpass:12000,
        playbackRate:1.25
      });
    }
  };

  audioSystem.bgmTimer=setInterval(tick,250);
}

window.addEventListener("pointerdown",unlockAudio,{once:true,capture:true});
window.addEventListener("keydown",unlockAudio,{once:true,capture:true});

document.addEventListener("click",event=>{
  const target=event.target?.closest?.("button,select");
  if(!target || target.disabled) return;
  playSfx("ui");
});

/* =========================================================
   데이터
========================================================= */

const COLORS=[

  {
    name:"백색",
    hex:"#f1f7ff",
    type:"power",
    effect:"공격력 강화"
  },

  {
    name:"적색",
    hex:"#ff4f64",
    type:"burn",
    effect:"화상"
  },

  {
    name:"주황",
    hex:"#ff8b3d",
    type:"blast",
    effect:"폭발"
  },

  {
    name:"황색",
    hex:"#ffd43b",
    type:"gold",
    effect:"돈 획득 증가"
  },

  {
    name:"녹색",
    hex:"#44d17a",
    type:"poison",
    effect:"중독"
  },

  {
    name:"연두",
    hex:"#8ff05a",
    type:"leech",
    effect:"흡혈"
  },

  {
    name:"청록",
    hex:"#39e1bd",
    type:"slow",
    effect:"둔화"
  },

  {
    name:"청색",
    hex:"#4f79ff",
    type:"pierce",
    effect:"관통"
  },

  {
    name:"보라",
    hex:"#b46cff",
    type:"split",
    effect:"분열 탄환"
  },

  {
    name:"분홍",
    hex:"#ff67c8",
    type:"homing",
    effect:"유도 탄환"
  }

];

const WEAPONS={

  pistol:{
    name:"권총",cost:0,damage:24,rate:4,speed:800,spread:.025,pellets:1,pierce:0,blast:0,
    category:"보조무기",desc:"기본형 반자동 권총. 모든 능력치가 무난하고 색상 능력을 시험하기 좋다. 초반에는 안정적이지만 후반에는 강화와 진화가 중요하다."
  },
  revolver:{
    name:"대구경 리볼버",cost:650,damage:58,rate:2.4,speed:920,spread:.018,pellets:1,pierce:1,blast:0,
    category:"중화력 권총",desc:"연사력은 낮지만 한 발이 강한 권총. 좁은 통로에서 정확한 조준으로 일반 적을 빠르게 정리하는 데 유리하다."
  },
  machinePistol:{
    name:"머신 피스톨",cost:1100,damage:10,rate:15,speed:840,spread:.11,pellets:1,pierce:0,blast:0,
    category:"초고속 보조무기",desc:"근거리에서 탄을 쏟아붓는 소형 자동화기. 개별 탄환은 약하지만 화상·중독·흡혈처럼 적중 횟수가 중요한 색상과 궁합이 좋다."
  },
  smg:{
    name:"SMG",cost:850,damage:12,rate:12,speed:850,spread:.09,pellets:1,pierce:0,blast:0,
    category:"기관단총",desc:"빠른 연사와 민첩한 운용이 장점인 근중거리 무기. 보라색 분열과 결합하면 스웜 SMG 합체의 핵심 재료가 된다."
  },
  shotgun:{
    name:"산탄총",cost:1300,damage:13,rate:1.5,speed:720,spread:.30,pellets:7,pierce:0,blast:0,
    category:"산탄총",desc:"한 번에 여러 발의 펠릿을 퍼뜨린다. 적이 가까울수록 모든 펠릿이 겹쳐 강력하며 폭발 색상과 조합하면 군중 제어가 뛰어나다."
  },
  doubleBarrel:{
    name:"더블배럴 샷건",cost:2100,damage:22,rate:.85,speed:700,spread:.36,pellets:10,pierce:0,blast:0,
    category:"중산탄총",desc:"느리지만 한 번의 방아쇠로 넓은 구역을 지운다. 보스에게 근접해 다수 펠릿을 모두 맞히면 매우 높은 순간 피해를 낸다."
  },
  autoShotgun:{
    name:"자동 산탄총",cost:3400,damage:14,rate:3.6,speed:760,spread:.28,pellets:6,pierce:0,blast:0,
    category:"자동 산탄총",desc:"산탄총의 범위와 자동화기의 연사력을 결합했다. 탄막이 두꺼워 몰려오는 적을 밀어내는 데 강하다."
  },
  carbine:{
    name:"전술 카빈",cost:2600,damage:28,rate:6.1,speed:1050,spread:.035,pellets:1,pierce:1,blast:0,
    category:"카빈",desc:"정확도·연사력·탄속이 고르게 높은 만능 총기. 장거리에서도 안정적이며 어느 색상과도 무난하게 어울린다."
  },
  rifle:{
    name:"돌격소총",cost:1900,damage:22,rate:7.2,speed:980,spread:.045,pellets:1,pierce:1,blast:0,
    category:"돌격소총",desc:"중거리 지속 화력의 표준. 테슬라 캐논과 합체해 썬더스톰을 만들 수 있다."
  },
  burst:{
    name:"버스트 라이플",cost:2350,damage:31,rate:5.4,speed:1040,spread:.035,pellets:2,pierce:1,blast:0,
    category:"점사소총",desc:"한 번의 발사 주기에 두 발을 겹쳐 쏘는 고화력 점사소총. 치명타와 공격력 계열 능력에서 강하다."
  },
  lmg:{
    name:"경기관총",cost:4500,damage:20,rate:10.5,speed:960,spread:.08,pellets:1,pierce:2,blast:0,
    category:"지원화기",desc:"높은 지속 화력과 약간의 관통을 제공한다. 적이 끊임없이 몰리는 장기 웨이브에서 안정적으로 전선을 유지한다."
  },
  dmr:{
    name:"DMR",cost:2750,damage:62,rate:2.4,speed:1200,spread:.018,pellets:1,pierce:3,blast:0,
    category:"지정사수소총",desc:"저격소총보다 빠르고 돌격소총보다 강하다. 엘리트 적을 연속으로 제거하기 좋으며 가우스 라이플과 특수 합체가 가능하다."
  },
  crossbow:{
    name:"컴파운드 석궁",cost:3150,damage:96,rate:1.35,speed:900,spread:.012,pellets:1,pierce:4,blast:0,
    category:"특수 투사체",desc:"느린 연사 대신 높은 단발 피해와 관통을 가진다. 중독·흡혈 계열과 섞으면 안정적인 생존형 저격 무기가 된다."
  },
  sniper:{
    name:"저격소총",cost:3600,damage:120,rate:.75,speed:1450,spread:.008,pellets:1,pierce:5,blast:0,
    category:"저격소총",desc:"극도로 정확하고 강한 단발 무기. 청색 관통을 선택하면 레일건 합체 조건을 만들 수 있다."
  },
  minigun:{
    name:"미니건",cost:5200,damage:16,rate:20,speed:980,spread:.12,pellets:1,pierce:1,blast:0,
    category:"중기관총",desc:"게임 내 최상급 연사력을 가진다. 개별 탄은 약하지만 상태 이상을 빠르게 누적하며 테슬라 캐논과 합체할 수 있다."
  },
  grenadeLauncher:{
    name:"유탄발사기",cost:5800,damage:88,rate:.95,speed:560,spread:.04,pellets:1,pierce:0,blast:105,
    category:"폭발화기",desc:"느린 투사체가 적중하면 넓게 폭발한다. 좁은 구역의 적 무리를 정리하는 데 특화되어 있으며 로켓 런처와 합체 가능하다."
  },
  tesla:{
    name:"테슬라 캐논",cost:6100,damage:78,rate:2.8,speed:880,spread:.04,pellets:1,pierce:4,blast:0,chain:3,
    category:"전격화기",desc:"탄환이 적을 관통하고 연쇄 전격을 일으킨다. 다수의 적이 밀집할수록 효율이 크게 올라간다."
  },
  plasma:{
    name:"플라즈마 캐논",cost:7200,damage:145,rate:1.65,speed:760,spread:.025,pellets:1,pierce:2,blast:85,
    category:"에너지 중화기",desc:"높은 단발 피해, 관통, 폭발을 모두 가진 고급 에너지 무기. 여러 최상위 합체의 핵심 재료다."
  },
  laserRifle:{
    name:"레이저 라이플",cost:8400,damage:44,rate:9.5,speed:1500,spread:.012,pellets:1,pierce:3,blast:0,
    category:"에너지 소총",desc:"탄속과 정확도가 매우 높아 사실상 즉시 적중에 가까운 느낌을 준다. 고속 지속 사격과 관통을 동시에 원하는 플레이에 적합하다."
  },
  gaussRifle:{
    name:"가우스 라이플",cost:10500,damage:210,rate:1.1,speed:1650,spread:.006,pellets:1,pierce:9,blast:0,
    category:"전자기 저격화기",desc:"초고속 탄환이 긴 직선을 꿰뚫는다. 다수의 적이 일렬로 몰릴 때 압도적이며 DMR과 합체해 방어선을 찢는 특수 무기를 만들 수 있다."
  },
  launcher:{
    name:"로켓 런처",cost:7800,damage:110,rate:.7,speed:620,spread:.03,pellets:1,pierce:0,blast:120,
    category:"대형 폭발화기",desc:"느린 연사 대신 매우 넓은 폭발 범위를 가진다. 주황 폭발 색상과 결합하면 카타스트로피 런처 합체가 열린다."
  },

  swarmSmg:{
    name:"스웜 SMG",cost:0,damage:26,rate:16,speed:960,spread:.16,pellets:2,pierce:1,blast:0,fusion:true,
    category:"합체 · 탄막",desc:"두 줄의 초고속 탄막을 흩뿌리는 합체 무기. 분열과 결합하면 화면을 다수의 탄환으로 채우는 데 특화된다."
  },
  railgun:{
    name:"레일건",cost:0,damage:340,rate:.62,speed:1800,spread:.002,pellets:1,pierce:14,blast:0,fusion:true,
    category:"합체 · 초관통",desc:"거의 흔들리지 않는 초고속 단발이 적의 대열을 통째로 관통한다. 보스 뒤의 일반 적까지 동시에 정리한다."
  },
  catastrophe:{
    name:"카타스트로피 런처",cost:0,damage:240,rate:.52,speed:720,spread:.015,pellets:1,pierce:1,blast:175,fusion:true,
    category:"합체 · 대폭발",desc:"폭발 반경이 매우 큰 종말급 런처. 적이 밀집한 웨이브에서 한 발의 가치가 극단적으로 높다."
  },
  thunderstorm:{
    name:"썬더스톰",cost:0,damage:150,rate:4.2,speed:1150,spread:.035,pellets:2,pierce:6,blast:0,chain:5,fusion:true,
    category:"합체 · 연쇄전격",desc:"빠른 2연장 전격탄이 관통과 연쇄를 동시에 일으킨다. 많은 적을 상대로 가장 안정적인 합체 무기 중 하나다."
  },
  infernoCycler:{
    name:"인페르노 사이클러",cost:0,damage:72,rate:3.1,speed:820,spread:.24,pellets:5,pierce:1,blast:72,fusion:true,
    category:"합체 · 화염산탄",desc:"산탄과 플라즈마 폭발을 결합한 근중거리 섬멸 무기. 한 번의 발사로 여러 소형 폭발을 겹치게 할 수 있다."
  },
  voidLance:{
    name:"보이드 랜스",cost:0,damage:520,rate:.7,speed:1900,spread:.0015,pellets:1,pierce:18,blast:65,fusion:true,
    category:"합체 · 초장거리",desc:"저격 탄환에 플라즈마 붕괴를 실은 초장거리 무기. 관통한 적 뒤에서도 작은 폭발을 만들어 대열을 무너뜨린다."
  },
  stormReaper:{
    name:"스톰 리퍼",cost:0,damage:62,rate:14,speed:1120,spread:.095,pellets:1,pierce:3,blast:0,chain:4,fusion:true,
    category:"합체 · 전격기관총",desc:"미니건의 연사력과 테슬라의 연쇄를 합친다. 적이 많을수록 화면 전체로 전격 피해가 번진다."
  },
  solarFlare:{
    name:"솔라 플레어",cost:0,damage:180,rate:6,speed:1500,spread:.018,pellets:1,pierce:5,blast:72,fusion:true,
    category:"합체 · 광열에너지",desc:"레이저의 속도와 플라즈마의 폭발을 동시에 가진다. 빠른 탄속 덕분에 원거리에서도 폭발을 정확히 배달한다."
  },
  aegisBreaker:{
    name:"이지스 브레이커",cost:0,damage:620,rate:.82,speed:1850,spread:.002,pellets:1,pierce:24,blast:0,fusion:true,
    category:"합체 · 방어선 파괴",desc:"DMR과 가우스 기술을 결합한 초관통 중저격 무기. 엘리트와 보스 주변의 적을 한 선으로 지우는 데 특화된다."
  },
  hellstorm:{
    name:"헬스톰 포대",cost:0,damage:330,rate:1.15,speed:690,spread:.06,pellets:2,pierce:0,blast:220,fusion:true,
    category:"합체 · 쌍발포격",desc:"유탄과 로켓을 쌍발로 발사해 거대한 두 개의 폭발권을 만든다. 느리지만 웨이브 제거력은 최상급이다."
  },

  cryoCarbine:{
    name:"크라이오 카빈",cost:4200,damage:34,rate:6.8,speed:1080,spread:.028,pellets:1,pierce:2,blast:0,
    category:"냉각 전술소총",desc:"탄속과 명중률이 높은 제어형 카빈. 청록 둔화 색상과 결합하면 빠른 적의 접근을 안정적으로 막으며, 관통 덕분에 좁은 길목에서도 효율이 좋다."
  },
  needleGun:{
    name:"니들 스웜",cost:3900,damage:8,rate:22,speed:1020,spread:.105,pellets:1,pierce:1,blast:0,
    category:"초고속 침탄총",desc:"아주 약한 침탄을 극단적으로 빠르게 쏜다. 중독·화상·흡혈처럼 적중 횟수에 비례해 강해지는 색상 효과를 빠르게 누적하는 특수 연사 무기다."
  },
  flechetteCannon:{
    name:"플레셰트 캐논",cost:6600,damage:38,rate:2.8,speed:980,spread:.21,pellets:8,pierce:3,blast:0,
    category:"관통 산탄포",desc:"여러 개의 금속 화살탄을 부채꼴로 발사하며 각 탄환이 적을 관통한다. 근거리 보스 화력과 밀집 적 정리를 동시에 노릴 수 있다."
  },
  mortar:{
    name:"중형 박격포",cost:7300,damage:170,rate:.58,speed:470,spread:.075,pellets:1,pierce:0,blast:165,
    category:"곡사 폭발화기",desc:"탄속은 느리지만 매우 넓은 폭발을 만드는 중화기. 빠르게 움직이는 단일 적보다 대규모 좀비 무리를 한 번에 지우는 데 특화된다."
  },
  arcRifle:{
    name:"아크 라이플",cost:7600,damage:52,rate:5.1,speed:1120,spread:.03,pellets:1,pierce:2,blast:0,chain:5,
    category:"연쇄 전격소총",desc:"탄환이 적중한 뒤 주변 적에게 전격이 연쇄된다. 적이 많을수록 한 발의 총 피해량이 커지는 군중전 특화 소총이다."
  },
  pulseCannon:{
    name:"펄스 캐논",cost:8700,damage:72,rate:3.4,speed:1250,spread:.045,pellets:3,pierce:2,blast:0,
    category:"삼중 펄스포",desc:"한 번의 발사에 세 개의 고속 에너지 펄스를 좁게 묶어 발사한다. 중거리에서 안정적인 순간 화력과 관통을 동시에 제공한다."
  },
  harpoon:{
    name:"하푼 레일러",cost:9400,damage:265,rate:.88,speed:1380,spread:.004,pellets:1,pierce:12,blast:0,
    category:"중량 관통포",desc:"거대한 단발 투사체가 적의 대열을 길게 뚫고 지나간다. 가우스 라이플보다 느리지만 한 발의 피해가 높아 엘리트와 보스 보조 처리에 강하다."
  },
  ionRepeater:{
    name:"이온 리피터",cost:9800,damage:27,rate:17.5,speed:1320,spread:.065,pellets:1,pierce:2,blast:0,
    category:"고속 에너지 기관총",desc:"높은 탄속과 연사력을 함께 가진 후반 자동화기. 일반 기관총보다 정확하고 관통력이 높아 원거리에서도 탄막 손실이 적다."
  },
  scatterLaser:{
    name:"스캐터 레이저",cost:11200,damage:40,rate:5.2,speed:1650,spread:.17,pellets:5,pierce:3,blast:0,
    category:"레이저 산탄기",desc:"다섯 줄의 초고속 레이저 펄스를 퍼뜨린다. 가까운 보스에게는 다중 적중, 먼 거리에서는 넓은 범위 제압이 가능하다."
  },
  microMissilePod:{
    name:"마이크로 미사일 포드",cost:12800,damage:76,rate:2.4,speed:720,spread:.19,pellets:4,pierce:0,blast:72,
    category:"다연장 미사일",desc:"작은 폭발 미사일 네 발을 동시에 흩뿌린다. 개별 폭발은 작지만 적이 많은 구역에 여러 폭발권을 겹쳐 만들 수 있다."
  },
  heavyRailPistol:{
    name:"헤비 레일 피스톨",cost:13600,damage:390,rate:.72,speed:1750,spread:.0025,pellets:1,pierce:16,blast:0,
    category:"초중량 권총",desc:"권총 형태지만 사실상 휴대형 레일건에 가까운 초고관통 무기. 연사력은 매우 낮지만 정확한 한 발의 가치가 크다."
  },
  vortexCannon:{
    name:"보텍스 캐논",cost:15400,damage:118,rate:2.2,speed:920,spread:.035,pellets:1,pierce:4,blast:92,chain:3,
    category:"복합 특수포",desc:"관통·폭발·연쇄 효과를 모두 조금씩 가진 고급 복합 무기. 한 분야의 극단적인 성능보다 다양한 전투 상황에 대응하는 유연성이 장점이다."
  },

  cryoNova:{
    name:"크라이오 노바",cost:0,damage:126,rate:5.4,speed:1280,spread:.028,pellets:2,pierce:5,blast:62,chain:0,fusion:true,
    category:"합체 · 냉각 폭발",desc:"크라이오 카빈과 플라즈마 기술을 합쳐 두 발의 냉각 에너지 탄을 발사한다. 관통 후 작은 폭발까지 발생해 밀집 적 제어에 강하다."
  },
  toxicHive:{
    name:"톡식 하이브",cost:0,damage:34,rate:13.5,speed:980,spread:.15,pellets:3,pierce:2,blast:48,chain:0,fusion:true,
    category:"합체 · 독성 군체",desc:"니들 스웜의 연사력과 미사일 포드의 범위를 결합한 독성 탄막 무기. 넓은 지역에 빠르게 상태 이상을 누적한다."
  },
  arcMortar:{
    name:"아크 모타르",cost:0,damage:260,rate:.95,speed:620,spread:.05,pellets:1,pierce:2,blast:190,chain:6,fusion:true,
    category:"합체 · 전격 포격",desc:"대형 폭발과 연쇄 전격이 동시에 발생하는 중포. 적이 많이 몰린 후반 웨이브에서 한 발로 광범위한 피해를 만든다."
  },
  starPiercer:{
    name:"스타 피어서",cost:0,damage:690,rate:1.05,speed:1950,spread:.001,pellets:1,pierce:28,blast:45,chain:0,fusion:true,
    category:"합체 · 초광속 관통",desc:"하푼 레일러의 중량 탄자와 레이저 기술을 결합한 최상급 관통 무기. 긴 직선을 거의 즉시 관통하며 마지막에 작은 에너지 폭발을 남긴다."
  },

  singularityEngine:{
    name:"싱귤래리티 엔진",cost:0,damage:410,rate:2.9,speed:1060,spread:.02,pellets:2,pierce:10,blast:145,chain:4,fusion:true,
    category:"합체 · 중력 붕괴",desc:"보텍스와 플라즈마를 압축한 이중 붕괴탄이 관통·폭발·연쇄를 동시에 일으킨다."
  },
  prismTyphoon:{
    name:"프리즘 타이푼",cost:0,damage:88,rate:12.5,speed:1720,spread:.16,pellets:4,pierce:6,blast:0,chain:2,fusion:true,
    category:"합체 · 유도 광폭풍",desc:"스캐터 레이저와 이온 탄막이 넓은 프리즘 폭풍을 만들어 빠른 적을 추적한다."
  },
  leviathanBarrage:{
    name:"리바이어던 배러지",cost:0,damage:520,rate:1.35,speed:980,spread:.08,pellets:3,pierce:10,blast:175,chain:0,fusion:true,
    category:"합체 · 중량 미사일",desc:"초중량 하푼 세 발이 미사일 폭발을 동반해 보스와 밀집 적을 함께 찢는다."
  },
  absoluteStorm:{
    name:"앱솔루트 스톰",cost:0,damage:165,rate:7.4,speed:1360,spread:.045,pellets:2,pierce:6,blast:68,chain:7,fusion:true,
    category:"합체 · 빙결 전격",desc:"냉각탄과 연쇄 번개가 결합해 빠른 적 무리를 멈추고 넓게 감전시킨다."
  },

  rainbowCopy:{
    name:"PRISM-Ω 복제품",cost:250000,damage:4200,rate:7,speed:1550,spread:.02,pellets:1,pierce:12,blast:0,replica:true,
    category:"초고가 특수무기",desc:"극비 실험무기를 민간용으로 재설계한 초고가 복제품. 가격이 매우 높지만 일반 무기와 비교하기 어려운 막대한 피해를 준다."
  },

  rainbow:{
    name:"∞ RAINBOW",cost:0,damage:999999999,rate:8,speed:1700,spread:.015,pellets:1,pierce:99,blast:0,admin:true,instantKill:true,
    category:"관리자 전용",desc:"적과 닿는 순간 사실상 즉시 제거하는 관리자 전용 무기. 실제 사용한 게임은 온라인 랭킹에서 제외된다."
  }

};

const EVOLUTION_NAMES={
  pistol:"화이트 팬텀",
  revolver:"심판의 식스",
  machinePistol:"벌처 스프레이",
  smg:"스웜 SMG",
  shotgun:"아포칼립스 샷건",
  doubleBarrel:"둠 브리처",
  autoShotgun:"템페스트 샷건",
  carbine:"스펙터 카빈",
  rifle:"보이드 라이플",
  burst:"트리니티 버스트",
  lmg:"워로드 LMG",
  dmr:"헌터 DMR",
  crossbow:"블러드 볼트",
  sniper:"레일 브레이커",
  minigun:"저지먼트 미니건",
  grenadeLauncher:"데몰리셔",
  tesla:"썬더 프리즘",
  plasma:"솔라 플라즈마",
  laserRifle:"헬리오스 라이플",
  gaussRifle:"마그네타 브레이커",
  launcher:"카타스트로피 런처",
  cryoCarbine:"앱솔루트 제로",
  needleGun:"바이오 해저드",
  flechetteCannon:"스틸 템페스트",
  mortar:"시즈 메이커",
  arcRifle:"체인 오버로드",
  pulseCannon:"트라이 펄서",
  harpoon:"리바이어던 피어스",
  ionRepeater:"이온 오버드라이브",
  scatterLaser:"프리즘 스프레더",
  microMissilePod:"미사일 레인",
  heavyRailPistol:"라스트 저지먼트",
  vortexCannon:"싱귤래리티 포지",
  rainbowCopy:"PRISM-Ω EX"
};

const UPGRADE_SUCCESS=[1,.93,.85,.76,.66,.56,.46,.36,.27,.19];

const PETS={
  drone:{
    name:"정찰 드론",cost:0,
    desc:"플레이어 어깨 높이 주변을 선회하며 가장 가까운 적을 자동 사격한다.",
    details:"쌍회전 날개, 전방 센서 눈, 하부 추진 노즐이 있는 소형 정찰기. 빠르게 적을 찾고 꾸준한 보조 사격을 제공한다.",
    damage:18,rate:1.7,range:340,color:"#64dcff",colorType:"power"
  },
  hound:{
    name:"기계 사냥개",cost:1800,
    desc:"귀여운 기계 강아지가 플레이어 곁을 달리며 가까운 적을 빠르게 공격한다.",
    details:"고급 모드 이상에서는 큰 눈, 둥근 얼굴, 흔들리는 귀와 꼬리, 짧은 다리 움직임이 추가된다. 초고퀄리티에서는 관절 반사광과 미세한 털·금속 질감까지 표현된다.",
    damage:34,rate:2.2,range:180,color:"#ffb067",colorType:"power"
  },
  medicBot:{
    name:"메딕 봇",cost:2600,
    desc:"전투보다 생존을 우선하며 일정 주기로 플레이어 체력을 회복한다.",
    details:"백색 의료 캡슐, 녹색 십자 표시, 양쪽 치료 팔, 회복 상태등이 표현된다. 장기전과 고난도 보스전에 특히 안정적이다.",
    heal:5,rate:.45,range:0,color:"#62eca0"
  },
  raven:{
    name:"보이드 레이븐",cost:4300,
    desc:"플레이어 주변을 날며 긴 사거리의 관통 지원탄을 발사한다.",
    details:"보랏빛 금속 날개가 실제로 퍼덕이고 꼬리 깃과 밝은 단안 센서가 있다. 멀리 있는 적을 먼저 깎아주는 원거리 보조형 펫이다.",
    damage:52,rate:1.15,range:420,color:"#b783ff",pierce:3,colorType:"pierce"
  },
  guardian:{
    name:"가디언 오브",cost:6200,
    desc:"공중에 떠 있는 방어 구체. 적탄 제거와 보조 사격을 동시에 수행한다.",
    details:"중앙 에너지 프리즘 주위로 두 개의 회전 링과 반투명 방어막이 돈다. 탄막이 많은 후반 웨이브에서 생존력을 크게 높인다.",
    damage:28,rate:1.3,range:300,color:"#ffe16b",shield:true,colorType:"power"
  },
  prismFox:{
    name:"프리즘 여우",cost:7600,
    desc:"빠르게 선회하며 유도 프리즘 탄환을 연속으로 발사한다.",
    details:"긴 귀와 세 갈래 빛꼬리가 움직이며, 공격할 때 꼬리 끝에서 분홍빛 유도 탄환이 튀어나온다. 빠른 적 추적에 강하다.",
    damage:42,rate:2.8,range:360,color:"#ff75d5",colorType:"homing",pierce:1
  },
  scrapCat:{
    name:"스크랩 캣",cost:5400,
    desc:"작고 민첩한 고양이형 로봇이 독성 침을 빠르게 연사한다.",
    details:"삼각 귀, 발광 눈, 짧은 수염 안테나와 유연한 꼬리를 가진다. 연사력이 높아 중독을 빠르게 누적시키는 데 특화된다.",
    damage:16,rate:6.5,range:270,color:"#71e58e",colorType:"poison",pellets:1
  },
  nightOwl:{
    name:"나이트 아울",cost:8800,
    desc:"높은 곳을 도는 올빼미 드론이 장거리 관통탄으로 후방의 적까지 노린다.",
    details:"넓은 원형 눈과 접히는 기계 날개를 가지고 있다. 사거리가 매우 길고 한 발의 피해와 관통력이 높다.",
    damage:78,rate:.95,range:560,color:"#8ca8ff",colorType:"pierce",pierce:5
  },
  nanoBee:{
    name:"나노 비 군체",cost:6900,
    desc:"작은 나노 드론 무리가 초고속으로 독성 미세탄을 퍼붓는다.",
    details:"하나의 펫처럼 따라다니지만 실제 표현은 여러 개의 작은 빛점이 군집 비행하는 형태다. 상태 이상 누적에 매우 강하다.",
    damage:9,rate:10.5,range:290,color:"#d9ff58",colorType:"poison",pellets:2
  },
  aegisTurtle:{
    name:"이지스 터틀",cost:9200,
    desc:"느긋한 거북이형 방어 펫. 적탄을 제거하면서 묵직한 지원탄을 발사한다.",
    details:"육각형 장갑 등껍질이 열렸다 닫히며 방어장을 만든다. 공격 빈도는 낮지만 생존 보조와 안정성이 뛰어나다.",
    damage:48,rate:.9,range:300,color:"#6de6d3",colorType:"slow",shield:true,pierce:2
  },
  phoenix:{
    name:"엠버 피닉스",cost:12500,
    desc:"불꽃으로 이루어진 작은 불사조가 화상 폭발탄을 날린다.",
    details:"날갯짓마다 불티가 흩어지고 꼬리 깃은 여러 겹의 화염으로 표현된다. 밀집한 적에게 화상과 작은 폭발을 동시에 누적시킨다.",
    damage:74,rate:1.25,range:410,color:"#ff7045",colorType:"burn",blast:46
  },
  frostSprite:{
    name:"프로스트 스프라이트",cost:9800,
    desc:"차가운 정령 드론이 청록빛 냉각탄을 발사해 적의 움직임을 늦춘다.",
    details:"반투명 결정 날개와 눈송이 고리를 가진 작은 정령형 펫. 빠른 적과 보스 주변의 잡몹을 제어하는 데 유용하다.",
    damage:38,rate:2.3,range:350,color:"#72efff",colorType:"slow",pierce:1
  },
  sparkImp:{
    name:"스파크 임프",cost:11000,
    desc:"장난꾸러기 전기 정령이 연쇄 번개탄을 던져 여러 적을 동시에 공격한다.",
    details:"작은 뿔, 번개 모양 꼬리, 양손의 전기 구체가 특징이다. 적이 많을수록 연쇄 공격 효율이 높아진다.",
    damage:45,rate:2.9,range:330,color:"#79c8ff",colorType:"slow",chain:4
  },
  crystalGolem:{
    name:"크리스탈 골렘",cost:14800,
    desc:"무거운 결정체 골렘이 느리지만 강력한 관통 결정탄을 발사한다.",
    details:"여러 개의 프리즘 조각이 떠서 하나의 작은 골렘 형태를 만든다. 공격할 때 팔 결정이 분리되어 강한 탄환으로 발사된다.",
    damage:125,rate:.7,range:380,color:"#d7c7ff",colorType:"power",pierce:4
  },
  moonRabbit:{
    name:"문라이트 래빗",cost:13200,
    desc:"달빛 토끼가 작은 회복을 제공하면서 백색 광탄으로 적을 지원 공격한다.",
    details:"긴 귀와 둥근 몸, 작은 달 모양 장식을 가진 귀여운 지원형 펫. 공격과 회복을 동시에 제공해 균형 잡힌 생존에 좋다.",
    damage:34,rate:1.8,range:320,heal:3,color:"#f1f7ff",colorType:"power"
  },
  voidJelly:{
    name:"보이드 젤리",cost:11800,
    desc:"공중을 둥실거리며 분열성 보이드 탄환을 퍼뜨리는 생체형 펫이다.",
    details:"반투명 몸체 안쪽에서 별빛 같은 입자가 흐르고 촉수가 천천히 흔들린다. 다수의 작은 적을 상대할 때 탄막 밀도가 높다.",
    damage:28,rate:3.4,range:340,color:"#b875ff",colorType:"split",pellets:2
  },
  rubyLion:{
    name:"루비 라이온",cost:18500,
    desc:"작은 사자 수호수가 강력한 폭발성 포효탄으로 전방을 쓸어버린다.",
    details:"붉은 결정 갈기와 금빛 눈을 가진 최상급 공격형 펫. 느린 연사 대신 높은 피해와 넓은 폭발 범위를 제공한다.",
    damage:155,rate:.62,range:420,color:"#ff4f64",colorType:"blast",blast:92,pierce:1
  }
};


const PET_RESET_VERSION=
  71;

function getPetSlotLimit(
  source=save
){

  const prestige=
    Math.max(
      0,
      Math.floor(
        Number(
          source?.prestige
        ) ||
        0
      )
    );

  return Math.min(
    Object.keys(
      PETS
    ).length,
    2+
    prestige
  );

}

function normalizeSavedPetSelection(){

  if(
    !Array.isArray(
      save.ownedPets
    )
  ){
    save.ownedPets=[
      "drone"
    ];
  }

  save.ownedPets=
    [
      ...new Set(
        save.ownedPets.filter(
          id =>
            Boolean(
              PETS[
                id
              ]
            )
        )
      )
    ];

  if(
    !save.ownedPets.includes(
      "drone"
    )
  ){
    save.ownedPets.unshift(
      "drone"
    );
  }

  if(
    !Array.isArray(
      save.selectedPets
    )
  ){
    save.selectedPets=
      save.selectedPet
        ?
        [
          save.selectedPet
        ]
        :
        [];
  }

  save.selectedPets=
    [
      ...new Set(
        save.selectedPets.filter(
          id =>
            save.ownedPets.includes(
              id
            ) &&
            Boolean(
              PETS[
                id
              ]
            )
        )
      )
    ]
      .slice(
        0,
        getPetSlotLimit()
      );

  if(
    !save.selectedPets.length
  ){
    save.selectedPets=[
      "drone"
    ];
  }

  save.selectedPet=
    save.selectedPets[0] ||
    "";

  return [
    ...save.selectedPets
  ];

}

function getSavedEquippedPets(){

  return normalizeSavedPetSelection();

}

function getOwnerEquippedPets(
  owner
){

  if(
    !owner
  ){
    return[];
  }

  const source=
    Array.isArray(
      owner.petIds
    )
      ?
      owner.petIds
      :
      owner.petId
        ?
        [
          owner.petId
        ]
        :
        [];

  return[
    ...new Set(
      source.filter(
        id =>
          Boolean(
            PETS[
              id
            ]
          )
      )
    )
  ];

}

function syncPrimaryPetFields(
  owner
){

  if(
    !owner
  ){
    return;
  }

  const ids=
    getOwnerEquippedPets(
      owner
    );

  owner.petIds=
    [
      ...ids
    ];

  owner.petId=
    ids[0] ||
    null;

}

function toggleSavedPetSelection(
  id
){

  if(
    !PETS[
      id
    ] ||
    !save.ownedPets.includes(
      id
    )
  ){
    return false;
  }

  normalizeSavedPetSelection();

  const selected=
    [
      ...save.selectedPets
    ];

  const index=
    selected.indexOf(
      id
    );

  if(
    index>=0
  ){
    selected.splice(
      index,
      1
    );

    save.selectedPets=
      selected;

  }else{

    const limit=
      getPetSlotLimit();

    if(
      selected.length>=
      limit
    ){
      showMessage(
        "펫 장착 슬롯 부족",
        `현재 ${limit}마리까지 장착 가능 · 환생할 때마다 +1`
      );

      return false;
    }

    selected.push(
      id
    );

    save.selectedPets=
      selected;
  }

  save.selectedPet=
    save.selectedPets[0] ||
    "";

  persist();

  return true;

}

function togglePlayerPetSelection(
  owner,
  id
){

  if(
    !owner ||
    !PETS[
      id
    ]
  ){
    return false;
  }

  const selected=
    getOwnerEquippedPets(
      owner
    );

  const index=
    selected.indexOf(
      id
    );

  if(
    index>=0
  ){
    selected.splice(
      index,
      1
    );

  }else{

    const limit=
      owner.local
        ?
        getPetSlotLimit()
        :
        Object.keys(
          PETS
        ).length;

    if(
      selected.length>=
      limit
    ){
      if(
        owner.local
      ){
        showMessage(
          "펫 장착 슬롯 부족",
          `현재 ${limit}마리까지 장착 가능합니다.`
        );
      }

      return false;
    }

    selected.push(
      id
    );
  }

  owner.petIds=
    selected;

  syncPrimaryPetFields(
    owner
  );

  /*
    v74:
    펫 장착 상태는 owner(player) 객체에만 존재한다.
    로컬/클라우드 저장에는 기록하지 않는다.
  */

  return true;

}

function resetAllPetProgress(
  options={}
){

  save.ownedPets=[
    "drone"
  ];

  save.selectedPets=[
    "drone"
  ];

  save.selectedPet=
    "drone";

  save.petDataResetVersion=
    PET_RESET_VERSION;

  if(
    player?.local
  ){
    player.petIds=[
      "drone"
    ];

    player.petId=
      "drone";

    player.petStates=
      {};
  }

  persist();

  if(
    typeof renderPetSelect===
    "function"
  ){
    renderPetSelect();
  }

  if(
    typeof renderPets===
      "function" &&
    player
  ){
    renderPets();
  }

  if(
    options.showMessage!==
      false
  ){
    showMessage(
      "펫 전체 초기화 완료",
      "정찰 드론 1마리만 보유·장착된 기본 상태로 돌아갔습니다."
    );
  }

}


const FUSIONS=[
  {id:"swarmSmg",name:"스웜 SMG",cost:2600,requires:["smg"],color:"split",desc:"SMG + 보라(분열) · 2연장 초고속 탄막"},
  {id:"railgun",name:"레일건",cost:5200,requires:["sniper"],color:"pierce",desc:"저격소총 + 청색(관통) · 초고관통 단발"},
  {id:"catastrophe",name:"카타스트로피 런처",cost:7800,requires:["launcher"],color:"blast",desc:"로켓 런처 + 주황(폭발) · 거대 폭발"},
  {id:"thunderstorm",name:"썬더스톰",cost:11000,requires:["tesla","rifle"],color:"slow",desc:"테슬라 캐논 + 돌격소총 + 청록(둔화) · 연쇄 전격 탄막"},
  {id:"infernoCycler",name:"인페르노 사이클러",cost:13500,requires:["shotgun","plasma"],color:"burn",desc:"산탄총 + 플라즈마 캐논 + 적색(화상) · 다중 화염폭발 산탄"},
  {id:"voidLance",name:"보이드 랜스",cost:16500,requires:["sniper","plasma"],color:"homing",desc:"저격소총 + 플라즈마 캐논 + 분홍(유도) · 초장거리 붕괴탄"},
  {id:"stormReaper",name:"스톰 리퍼",cost:19000,requires:["minigun","tesla"],color:"slow",desc:"미니건 + 테슬라 캐논 + 청록(둔화) · 초고속 연쇄 전격"},
  {id:"solarFlare",name:"솔라 플레어",cost:22000,requires:["laserRifle","plasma"],color:"power",desc:"레이저 라이플 + 플라즈마 캐논 + 백색(공격력) · 고속 광열 폭발"},
  {id:"aegisBreaker",name:"이지스 브레이커",cost:26000,requires:["dmr","gaussRifle"],color:"pierce",desc:"DMR + 가우스 라이플 + 청색(관통) · 초고관통 방어선 파괴"},
  {id:"hellstorm",name:"헬스톰 포대",cost:30000,requires:["grenadeLauncher","launcher"],color:"blast",desc:"유탄발사기 + 로켓 런처 + 주황(폭발) · 쌍발 초대형 포격"},
  {id:"cryoNova",name:"크라이오 노바",cost:34000,requires:["cryoCarbine","plasma"],color:"slow",desc:"크라이오 카빈 + 플라즈마 캐논 + 청록(둔화) · 냉각 관통 폭발"},
  {id:"toxicHive",name:"톡식 하이브",cost:39000,requires:["needleGun","microMissilePod"],color:"poison",desc:"니들 스웜 + 마이크로 미사일 포드 + 녹색(중독) · 독성 군체 탄막"},
  {id:"arcMortar",name:"아크 모타르",cost:45000,requires:["mortar","arcRifle"],color:"blast",desc:"중형 박격포 + 아크 라이플 + 주황(폭발) · 대형 전격 포격"},
  {id:"starPiercer",name:"스타 피어서",cost:52000,requires:["harpoon","laserRifle"],color:"pierce",desc:"하푼 레일러 + 레이저 라이플 + 청색(관통) · 초광속 초관통"},
  {id:"singularityEngine",name:"싱귤래리티 엔진",cost:65000,requires:["vortexCannon","plasma"],color:"split",desc:"보텍스 캐논 + 플라즈마 + 보라(분열) · 중력 붕괴"},
  {id:"prismTyphoon",name:"프리즘 타이푼",cost:78000,requires:["scatterLaser","ionRepeater"],color:"homing",desc:"스캐터 레이저 + 이온 리피터 + 분홍(유도) · 광폭풍"},
  {id:"leviathanBarrage",name:"리바이어던 배러지",cost:94000,requires:["harpoon","microMissilePod"],color:"blast",desc:"하푼 레일러 + 미사일 포드 + 주황(폭발) · 중량 포격"},
  {id:"absoluteStorm",name:"앱솔루트 스톰",cost:112000,requires:["cryoCarbine","arcRifle"],color:"slow",desc:"크라이오 카빈 + 아크 라이플 + 청록(둔화) · 빙결 전격"}
];

const MELEE_WEAPONS={
  knife:{
    name:"전술 나이프",cost:900,damage:95,range:72,cooldown:.55,arc:1.45,
    desc:"기본 근접무기. 사거리는 짧지만 공격 속도가 가장 빠른 편이라 위험한 순간에 즉시 사용할 수 있다."
  },
  wornSword:{
    name:"낡은 칼",cost:0,damage:135,range:88,cooldown:.82,arc:1.55,
    desc:"녹슬고 무뎌졌지만 나이프보다 긴 사거리와 넓은 베기 범위를 가진 값싼 초반용 검."
  },
  machete:{
    name:"마체테",cost:1600,damage:165,range:92,cooldown:.78,arc:1.7,
    desc:"넓은 횡베기로 여러 적을 동시에 맞히기 쉬운 실전형 근접무기."
  },
  katana:{
    name:"카타나",cost:7000,damage:420,range:145,cooldown:.70,arc:1.58,
    desc:"긴 사거리와 빠른 발도 검기를 가진 고급 검. 직선형 잔상과 날카로운 충격파가 연속으로 나타난다."
  },
  axe:{
    name:"소방 도끼",cost:3400,damage:320,range:105,cooldown:1.15,arc:1.35,
    desc:"느리지만 매우 강한 일격과 충격파를 만든다. 적 무리가 가까이 붙었을 때 한 번에 밀어내듯 정리한다."
  },
  shockBaton:{
    name:"전기봉",cost:5200,damage:210,range:98,cooldown:.72,arc:1.8,slow:3,
    desc:"청록 전기 아크를 흩뿌리며 맞은 적을 둔화시키는 제어형 근접무기."
  },
  lightsaber:{
    name:"광선검",cost:18000,damage:680,range:158,cooldown:.56,arc:1.78,colorFromPlayer:true,
    desc:"현재 장착 총기의 탄환 색상과 같은 빛을 내는 최상급 근접무기. 다층 광검 잔상과 긴 에너지 검기를 만든다."
  }
};

/* v110: 모든 런 상점 가격을 올리고, 고가 장비일수록 인상 폭이 커진다. */
function v110HardenPrice(value){
  if(!Number.isFinite(value) || value<=0) return value;
  const factor=1.32+Math.min(.38,Math.log10(value+1)*.075);
  return Math.ceil(value*factor/50)*50;
}
for(const catalog of [WEAPONS,PETS,MELEE_WEAPONS]){
  for(const item of Object.values(catalog)) item.cost=v110HardenPrice(item.cost);
}


const GRAPHICS_MODES={
  ultraPerformance:{
    name:"초성능 모드",
    style:"minimal",
    particleScale:.015,
    rainScale:0,
    detail:0,
    glow:false,
    shadows:false,
    renderScaleMobile:.42,
    renderScaleDesktop:.58,
    targetFpsMobile:30,
    targetFpsDesktop:45,
    postFx:false,
    reflections:false
  },
  performance:{
    name:"성능 모드",
    style:"lean",
    particleScale:.32,
    rainScale:.35,
    detail:1,
    glow:false,
    shadows:false,
    renderScaleMobile:.72,
    renderScaleDesktop:.85,
    targetFpsMobile:60,
    targetFpsDesktop:60,
    postFx:false,
    reflections:false
  },
  normal:{
    name:"기본 모드",
    style:"standard",
    particleScale:1,
    rainScale:1,
    detail:2,
    glow:false,
    shadows:true,
    renderScaleMobile:.9,
    renderScaleDesktop:1,
    targetFpsMobile:60,
    targetFpsDesktop:60,
    postFx:false,
    reflections:false
  },
  high:{
    name:"고급 모드",
    style:"neon",
    particleScale:1.35,
    rainScale:1.15,
    detail:4,
    glow:true,
    shadows:true,
    renderScaleMobile:.95,
    renderScaleDesktop:1.05,
    targetFpsMobile:60,
    targetFpsDesktop:60,
    postFx:true,
    reflections:true
  },
  ultra:{
    name:"초고퀄리티 모드",
    style:"cinematic",
    particleScale:3.25,
    rainScale:2.05,
    detail:9,
    glow:true,
    shadows:true,
    renderScaleMobile:1,
    renderScaleDesktop:1.5,
    targetFpsMobile:60,
    targetFpsDesktop:60,
    postFx:true,
    reflections:true
  }
};

const GAME_MINUTES_PER_REAL_MINUTE=15;
const GAME_MINUTES_PER_REAL_SECOND=GAME_MINUTES_PER_REAL_MINUTE/60;

const JOBS={

  soldier:{
    name:"군인",
    cost:0,
    desc:"공격력 +15%",
    ultimate:"융단 공습",
    ultimates:[
      {id:"carpetStrike",name:"융단 공습",desc:"넓은 전투 지역을 연속 폭격해 다수의 적을 동시에 제거하는 범위 섬멸형 궁극기."},
      {id:"bunkerBuster",name:"정밀 벙커버스터",desc:"가장 강한 적을 추적해 초고화력 탄두를 투하하는 보스·엘리트 처형형 궁극기."}
    ]
  },

  student:{
    name:"학생",
    cost:3,
    desc:"이동속도 증가",
    ultimate:"제로 타임",
    ultimates:[
      {id:"zeroTime",name:"제로 타임",desc:"주변 적의 시간을 거의 멈춰 긴 시간 동안 이동을 크게 둔화시키는 제어형 궁극기."},
      {id:"secondChance",name:"세컨드 찬스",desc:"체력을 크게 회복하고 대시·근접 공격 재사용 대기시간을 즉시 초기화하는 생존형 궁극기."}
    ]
  },

  scientist:{
    name:"과학자",
    cost:5,
    desc:"속성 공격 강화",
    ultimate:"원소 폭풍",
    ultimates:[
      {id:"elementStorm",name:"원소 폭풍",desc:"주변 적에게 화상·중독·둔화를 동시에 걸고 직접 피해까지 주는 복합 상태 이상 궁극기."},
      {id:"chainReaction",name:"연쇄 붕괴",desc:"여러 적을 차례로 폭발시키며 주변 적까지 휩쓰는 고밀도 연쇄 폭발 궁극기."}
    ]
  },

  courier:{
    name:"배달원",
    cost:5,
    desc:"초고속 이동",
    ultimate:"팬텀 러시",
    ultimates:[
      {id:"phantomRush",name:"팬텀 러시",desc:"짧은 시간 무적 상태로 전장을 가로지르며 주변 적에게 충격 피해를 주는 돌파형 궁극기."},
      {id:"expressStorm",name:"익스프레스 스톰",desc:"빠른 연속 충격파를 여러 방향으로 발생시켜 근중거리 적을 한 번에 정리하는 공격형 궁극기."}
    ]
  },

  guard:{
    name:"경비원",
    cost:6,
    desc:"방어력·보호막",
    ultimate:"불멸 요새",
    ultimates:[
      {id:"immortalFortress",name:"불멸 요새",desc:"대형 보호막을 즉시 충전하고 잠시 무적이 되어 위험한 순간을 버티는 순수 방어형 궁극기."},
      {id:"counterPulse",name:"카운터 펄스",desc:"주변 적탄을 제거하고 제거한 탄막과 주변 적 수에 비례해 반격 피해를 주는 방어 반격형 궁극기."}
    ]
  },

  medic:{
    name:"의무병",
    cost:7,
    desc:"체력 재생",
    ultimate:"대규모 회복",
    ultimates:[
      {id:"massHeal",name:"대규모 회복",desc:"모든 생존 플레이어의 체력을 크게 회복하고 짧은 보호막을 부여하는 팀 회복형 궁극기."},
      {id:"reviveWave",name:"소생 파동",desc:"쓰러진 팀원을 전투에 복귀시키고 살아 있는 팀원도 함께 회복하는 멀티플레이 특화 궁극기."}
    ]
  },

  engineer:{
    name:"엔지니어",
    cost:8,
    desc:"공격 속도 강화",
    ultimate:"드론 군단",
    ultimates:[
      {id:"droneArmy",name:"드론 군단",desc:"현재 화면의 여러 적에게 자동 추적 지원탄을 대량 발사하는 범용 화력 지원 궁극기."},
      {id:"overclockNetwork",name:"오버클럭 네트워크",desc:"펫의 공격·회복 재사용 시간을 초기화하고 추가 지원 사격을 집중시키는 펫 강화형 궁극기."}
    ]
  },

  firefighter:{
    name:"소방관",
    cost:8,
    desc:"높은 체력",
    ultimate:"인페르노",
    ultimates:[
      {id:"inferno",name:"인페르노",desc:"넓은 지역의 적을 불태우고 지속 화상을 남기는 광역 화염 궁극기."},
      {id:"firebreak",name:"파이어브레이크",desc:"거대한 폭발 충격파로 근처 적과 적탄을 동시에 밀어내듯 제거하는 긴급 방어형 궁극기."}
    ]
  }

};

const ENEMY_TYPES={

  walker:{
    name:"감염자",
    hp:45,
    speed:52,
    damage:7,
    radius:17,
    color:"#60705f"
  },

  runner:{
    name:"질주 감염자",
    hp:33,
    speed:95,
    damage:6,
    radius:15,
    color:"#797153"
  },

  tank:{
    name:"거대 감염자",
    hp:155,
    speed:34,
    damage:12,
    radius:27,
    color:"#56635a"
  },

  spitter:{
    name:"산성 감염자",
    hp:64,
    speed:44,
    damage:7,
    radius:19,
    color:"#4e8068"
  },

  charger:{
    name:"돌진 감염자",
    hp:98,
    speed:54,
    damage:10,
    radius:21,
    color:"#865a53"
  },

  bomber:{
    name:"폭발 감염자",
    hp:50,
    speed:62,
    damage:12,
    radius:19,
    color:"#8d624c"
  }

};

const BOSSES=[

  ["THE BUTCHER","#93484e"],
  ["ABOMINATION","#744f8e"],
  ["PLAGUE MOTHER","#527b58"],
  ["IRON TYRANT","#566570"],
  ["RED CHARGER","#a44c42"],
  ["HIVE KING","#8d7048"],
  ["VOID STALKER","#504774"],
  ["BONE TITAN","#918673"],
  ["STORM HOST","#527386"],
  ["COLLAPSE","#81376c"]

];

const ROUTES={

  safe:{
    name:"안전 구역",
    desc:"적 -20% · 보상 -10%",
    enemyMult:.8,
    rewardMult:.9
  },

  supply:{
    name:"보급 지역",
    desc:"보상 증가",
    enemyMult:1,
    rewardMult:1.35
  },

  infected:{
    name:"감염 지역",
    desc:"적 +25% · 보상 +25%",
    enemyMult:1.25,
    rewardMult:1.25
  },

  elite:{
    name:"엘리트 지역",
    desc:"다음 웨이브 ELITE",
    enemyMult:1.2,
    rewardMult:1.5,
    forceElite:true
  },

  boss:{
    name:"보스 지역",
    desc:"추가 보스",
    enemyMult:1.25,
    rewardMult:1.7,
    extraBoss:true
  }

};

const MISSION_NAMES={

  exterminate:
    "감염자 섬멸",

  survive:
    "생존",

  defend:
    "발전기 방어",

  collect:
    "보급품 회수",

  nests:
    "감염 둥지 파괴"

};

/* =========================================================
   Canvas
========================================================= */

const canvas=
  $("game");

const ctx=
  canvas.getContext(
    "2d",
    {
      alpha:false
    }
  );

const IS_MOBILE=
  matchMedia(
    "(pointer:coarse)"
  ).matches ||
  navigator.maxTouchPoints>
    0;

document.body.classList.toggle(
  "mobile",
  IS_MOBILE
);

const WORLD_Y_SCALE=
  .64;

let WIDTH=
  960;

let HEIGHT=
  540;

const camera={

  x:0,
  y:0,

  sx:0,
  sy:0,

  shake:0

};

function updateResponsiveControls(){

  const viewport=
    window.visualViewport;

  const viewportWidth=
    Math.max(
      280,
      viewport
        ?
        viewport.width
        :
        window.innerWidth
    );

  const viewportHeight=
    Math.max(
      280,
      viewport
        ?
        viewport.height
        :
        window.innerHeight
    );

  const landscape=
    viewportWidth>
    viewportHeight;

  /*
    화면이 작아지거나 브라우저가 확대되면
    실제 CSS 뷰포트가 줄어들기 때문에
    버튼과 조이스틱도 함께 축소된다.

    반대로 큰 화면에서는 너무 과도하게
    커지지 않도록 최대값을 제한한다.
  */
  const referenceWidth=
    landscape
      ?
      900
      :
      430;

  const referenceHeight=
    landscape
      ?
      520
      :
      820;

  const scale=
    clamp(
      Math.min(
        viewportWidth/
        referenceWidth,
        viewportHeight/
        referenceHeight
      ),
      .64,
      1.22
    );

  const root=
    document.documentElement;

  const scaled=(
    base,
    min,
    max
  ) =>
    `${Math.round(
      clamp(
        base*scale,
        min,
        max
      )
    )}px`;

  root.style.setProperty(
    "--pause-size",
    scaled(44,38,54)
  );

  root.style.setProperty(
    "--pause-top",
    scaled(160,108,184)
  );

  root.style.setProperty(
    "--pause-right",
    scaled(10,7,14)
  );

  root.style.setProperty(
    "--admin-top",
    scaled(212,148,244)
  );

  root.style.setProperty(
    "--ultimate-size",
    scaled(76,56,92)
  );

  root.style.setProperty(
    "--ultimate-right",
    scaled(18,10,24)
  );

  root.style.setProperty(
    "--ultimate-bottom",
    scaled(160,108,192)
  );

  root.style.setProperty(
    "--dash-size",
    scaled(56,44,68)
  );

  root.style.setProperty(
    "--dash-right",
    scaled(104,72,126)
  );

  root.style.setProperty(
    "--dash-bottom",
    scaled(175,118,210)
  );

  root.style.setProperty(
    "--melee-size",
    scaled(58,44,70)
  );

  root.style.setProperty(
    "--melee-right",
    scaled(165,112,198)
  );

  root.style.setProperty(
    "--melee-bottom",
    scaled(175,118,210)
  );

  root.style.setProperty(
    "--stick-size",
    scaled(124,88,150)
  );

  root.style.setProperty(
    "--stick-knob-size",
    scaled(52,38,64)
  );

  root.style.setProperty(
    "--stick-bottom",
    scaled(16,8,22)
  );

  root.style.setProperty(
    "--move-stick-left",
    scaled(13,8,20)
  );

  root.style.setProperty(
    "--aim-stick-right",
    scaled(16,8,22)
  );

}

function resize(){

  updateResponsiveControls();

  const ratio=
    innerHeight/
    Math.max(
      innerWidth,
      1
    );

  /* Keep the drawing size in the screen's shape, otherwise everything is
     stretched. Tall phones see a fixed area, so characters stay large enough to read. */
  const BASE_WIDTH=960,MIN_HEIGHT=540,MAX_HEIGHT=1300;
  if(ratio>MAX_HEIGHT/BASE_WIDTH){
    const area=1000000;
    WIDTH=Math.round(Math.sqrt(area/ratio));
    HEIGHT=Math.round(WIDTH*ratio);
  }else if(ratio<MIN_HEIGHT/BASE_WIDTH){
    HEIGHT=MIN_HEIGHT;
    WIDTH=Math.round(MIN_HEIGHT/ratio);
  }else{
    WIDTH=BASE_WIDTH;
    HEIGHT=Math.round(BASE_WIDTH*ratio);
  }

  const mode=
    GRAPHICS_MODES[save.graphicsMode] ||
    GRAPHICS_MODES.normal;

  const renderScale=
    clamp(
      IS_MOBILE
        ? mode.renderScaleMobile
        : mode.renderScaleDesktop,
      .45,
      1.35
    );

  canvas.width=
    Math.max(
      320,
      Math.round(WIDTH*renderScale)
    );

  canvas.height=
    Math.max(
      240,
      Math.round(HEIGHT*renderScale)
    );

  ctx.setTransform(
    renderScale,
    0,
    0,
    renderScale,
    0,
    0
  );

  ctx.imageSmoothingEnabled=
    save.graphicsMode!=="ultraPerformance";

}

function project(
  x,
  y,
  z=0
){

  return{

    x:
      x-
      camera.x+
      WIDTH/
      2+
      camera.sx,

    y:
      (
        y-
        camera.y
      )*
      WORLD_Y_SCALE+
      HEIGHT/
      2-
      z+
      camera.sy

  };

}

function screenToWorld(
  clientX,
  clientY
){

  const rect=
    canvas.getBoundingClientRect();

  const sx=
    (
      clientX-
      rect.left
    )*
    WIDTH/
    rect.width;

  const sy=
    (
      clientY-
      rect.top
    )*
    HEIGHT/
    rect.height;

  return{

    x:
      camera.x+
      sx-
      WIDTH/
      2,

    y:
      camera.y+
      (
        sy-
        HEIGHT/
        2
      )/
      WORLD_Y_SCALE

  };

}

addEventListener(
  "resize",
  resize
);

if(
  window.visualViewport
){

  window.visualViewport.addEventListener(
    "resize",
    resize
  );

  window.visualViewport.addEventListener(
    "scroll",
    updateResponsiveControls
  );

}

resize();

/* =========================================================
   성능 제한
========================================================= */

let MAX_BULLETS=
  IS_MOBILE
    ?
    220
    :
    480;

let MAX_ENEMY_BULLETS=
  IS_MOBILE
    ?
    130
    :
    260;

let MAX_PARTICLES=
  IS_MOBILE
    ?
    280
    :
    620;

let MAX_FLOATING_TEXTS=
  IS_MOBILE
    ?
    45
    :
    100;

let MAX_ENEMIES=
  IS_MOBILE
    ?
    120
    :
    220;

let MAX_EXPLOSION_TARGETS=
  8;

/* =========================================================
   상태
========================================================= */

let state=
  "menu";

function syncGameplayTextSelection(){

  const shouldLock=
    state==="playing" ||
    state==="waveComplete";

  document.body.classList.toggle(
    "gameplay-text-lock",
    shouldLock
  );

}

let gameMode=
  "normal";

let paused=
  false;

let runEnded=
  false;

let runUsedAuto=
  false;

let runAdminUsed=
  false;

let profileKillsCreditedThisRun=
  0;

let autoMode=
  Boolean(
    save.autoMode
  );

let adminMode=
  false;

let adminInvincible=
  false;

let wave=
  0;

let score=
  0;

let money=
  0;

let runTime=
  0;

let evolutionCores=
  0;

let eliteWave=
  false;

let currentRoute=
  "safe";

let selectedRoute=
  "safe";

let currentBoss=
  null;

let weather=
  "clear";

let timeOfDay=
  "morning";

let gameClockMinutes=
  8*60;

let graphicsMode=
  save.graphicsMode ||
  "ultra";

function applyPerformanceCaps(){

  if(graphicsMode==="ultraPerformance"){
    MAX_BULLETS=IS_MOBILE?120:220;
    MAX_ENEMY_BULLETS=IS_MOBILE?70:130;
    MAX_PARTICLES=IS_MOBILE?72:120;
    MAX_FLOATING_TEXTS=IS_MOBILE?22:38;
    MAX_ENEMIES=IS_MOBILE?92:150;
    MAX_EXPLOSION_TARGETS=6;
    return;
  }

  if(graphicsMode==="performance"){
    MAX_BULLETS=IS_MOBILE?180:340;
    MAX_ENEMY_BULLETS=IS_MOBILE?105:190;
    MAX_PARTICLES=IS_MOBILE?170:360;
    MAX_FLOATING_TEXTS=IS_MOBILE?34:70;
    MAX_ENEMIES=IS_MOBILE?110:190;
    MAX_EXPLOSION_TARGETS=8;
    return;
  }

  MAX_BULLETS=IS_MOBILE?220:480;
  MAX_ENEMY_BULLETS=IS_MOBILE?130:260;
  MAX_PARTICLES=IS_MOBILE?280:620;
  MAX_FLOATING_TEXTS=IS_MOBILE?45:100;
  MAX_ENEMIES=IS_MOBILE?120:220;
  MAX_EXPLOSION_TARGETS=8;
}

applyPerformanceCaps();

/*
  v78 · 멀티 실전 성능 상한

  그래픽 설정 표시는 그대로 유지하되,
  멀티에서는 실제 전투 객체 수를 자동으로 제한한다.
  특히 연사 무기 + 다수 적 조합에서 호스트가 멈추는 것을 줄인다.
*/
function getActiveBulletCap(){

  if(
    !multiplayer?.active
  ){
    return MAX_BULLETS;
  }

  const count=
    getMultiplayerPlayerCount();

  if(
    count>=4
  ){
    return IS_MOBILE
      ?
      80
      :
      165;
  }

  if(
    count===3
  ){
    return IS_MOBILE
      ?
      100
      :
      200;
  }

  return IS_MOBILE
    ?
    120
    :
    240;

}

function getActiveEnemyBulletCap(){

  if(
    !multiplayer?.active
  ){
    return MAX_ENEMY_BULLETS;
  }

  const count=
    getMultiplayerPlayerCount();

  if(
    count>=4
  ){
    return IS_MOBILE
      ?
      56
      :
      100;
  }

  if(
    count===3
  ){
    return IS_MOBILE
      ?
      68
      :
      125;
  }

  return IS_MOBILE
    ?
    80
    :
    150;

}


function getActiveEnemyCap(){

  if(
    !multiplayer?.active
  ){
    return MAX_ENEMIES;
  }

  const count=
    getMultiplayerPlayerCount();

  if(count>=4){
    return IS_MOBILE
      ?
      52
      :
      82;
  }

  if(count===3){
    return IS_MOBILE
      ?
      60
      :
      96;
  }

  return IS_MOBILE
    ?
    70
    :
    112;

}



let lastRuntimeError=
  null;

let multiplayerHeartbeatTimer=
  0;

let spawnRemaining=
  0;

let spawnTimer=
  0;

let pendingLevelUps=
  0;

let cleanupTimer=
  0;

let runRandom=
  Math.random;

let mission={

  type:"exterminate",

  target:0,

  progress:0,

  timer:0

};

const players=
  new Map();

const enemies=[];

const bullets=[];

const enemyBullets=[];

const particles=[];

const floatingTexts=[];

const objectives=[];

let player=
  null;

const input={

  keys:
    new Set(),

  moveX:0,

  moveY:0,

  aimX:1,

  aimY:0,

  firing:false

};

/* =========================================================
   멀티
========================================================= */

/*
  v66 멀티플레이 안정화

  기존에는 2명만 접속해도
  - 각 플레이어 입력 최대 24~30회/초
  - 호스트 전체 스냅샷 최대 12~15회/초
  를 Broadcast로 전송했다.

  Supabase Realtime의 프로젝트 메시지 제한을 넘기지 않도록
  입력/스냅샷 전송률을 크게 낮추고 로컬 예측/보간을 사용한다.
*/
/*
  v68 4인 멀티플레이 최적화

  - 입력: 클라이언트 -> 호스트, 최대 4 Hz
  - 월드 프레임: 위치/체력 중심의 가벼운 상태, 약 4 Hz
  - 전체 스냅샷: 호스트 승계용 상세 상태, 2.5초마다
  - 투사체 프레임: 화면 표시용 최소 필드, 약 2 Hz
  - 전체 장비 상태: 별도 roster로 저주기/변경 시 동기화
*/
const MULTIPLAYER_MAX_PLAYERS=
  4;

const MULTI_SYNC_PROFILES={

  /*
    v86:
    적은 작은 순환 청크로 전송하고 플레이어 상태는 더 자주 갱신한다.
    전체 JSON 크기는 줄이면서 움직임 체감 지연을 낮춘다.
  */
  2:{
    inputActive:.08,
    inputIdle:.70,
    frame:.12,
    projectile:.38,
    fullSnapshot:12.00,
    loadoutRoster:10.00
  },

  3:{
    inputActive:.10,
    inputIdle:.85,
    frame:.14,
    projectile:.46,
    fullSnapshot:15.00,
    loadoutRoster:12.00
  },

  4:{
    inputActive:.125,
    inputIdle:1.00,
    frame:.17,
    projectile:.56,
    fullSnapshot:18.00,
    loadoutRoster:14.00
  }

};

function getMultiplayerPlayerCount(){

  if(
    !multiplayer?.active
  ){
    return 1;
  }

  return clamp(
    Math.max(
      1,
      multiplayer.members.size ||
      players.size ||
      1
    ),
    1,
    MULTIPLAYER_MAX_PLAYERS
  );

}

function getMultiplayerMoneyMultiplier(){
  const count=
    multiplayer?.active
      ? getMultiplayerPlayerCount()
      : 1;

  return(
    [
      1,
      1,
      1.25,
      1.5,
      1.75
    ][count] ||
    1
  );
}

function getMultiplayerSyncProfile(){

  const count=
    getMultiplayerPlayerCount();

  if(
    count>=4
  ){
    return MULTI_SYNC_PROFILES[4];
  }

  if(
    count===3
  ){
    return MULTI_SYNC_PROFILES[3];
  }

  return MULTI_SYNC_PROFILES[2];

}

const MULTI_HEARTBEAT_INTERVAL=8;
const MULTI_PING_INTERVAL=8;
const MULTI_PACKET_TIMEOUT=45000;
const MULTI_SNAPSHOT_TIMEOUT=24000;

const MULTI_RECONNECT_BASE_DELAY=2200;
const MULTI_RECONNECT_MAX_DELAY=22000;

const NETWORK_MAX_BULLETS=
  IS_MOBILE ? 14 : 22;

const NETWORK_MAX_ENEMY_BULLETS=
  IS_MOBILE ? 18 : 28;

const multiplayer={

  active:false,

  roomCode:"",

  channel:null,

  members:
    new Map(),

  remoteInputs:
    new Map(),

  joinedAt:0,

  hostId:null,

  isHost:false,

  teamUsedAuto:false,

  snapshotTimer:0,
  fullSnapshotTimer:0,
  projectileSyncTimer:0,
  loadoutRosterTimer:0,

  frameSeq:0,
  lastFrameSeq:-1,
  projectileSeq:0,
  lastProjectileSeq:-1,

  inputTimer:0,

  shopReady:
    new Set(),

  teamAdminUsed:false,
  adminPaused:false,
  publicRoom:false,
  heartbeatTimer:0,
  pingTimer:0,
  starting:false,
  reconnectAttempts:0,
  reconnectTimer:null,
  reconnecting:false,
  connectionState:"offline",
  eventSeq:0,
  sessionId:createId(),
  snapshotSeq:0,
  lastSnapshotSeq:-1,
  lastInputSeq:new Map(),
  seenCriticalEvents:new Set(),
  pendingPings:new Map(),
  lastSnapshotAt:0,
  lastPacketAt:0,
  latencyMs:0,
  jitterMs:0,
  sendFailures:0,

  /* v85 · 네트워크 안정성 상태 */
  inFlightEvents:new Set(),
  snapshotTimeoutStrikes:0,
  packetTimeoutStrikes:0,
  lastSnapshotTimeoutCheckAt:0,
  lastPacketTimeoutCheckAt:0,

  /* v86 · 적 상태 델타 전송 */
  enemyFrameCursor:0,
  pendingRemovedEnemyIds:new Set(),
  clientEnemyFrameMap:new Map(),
  clientEnemyPruneAt:0,
  lastWorldFrameBytes:0,
  lastProjectileFrameBytes:0,
  lastFrameApplyMs:0,
  networkMetricAt:0,

  lastInputSignature:"",
  lastInputSentAt:0,
  hostChangedAt:0,
  hostElectionLockedUntil:0,
  lastPongAt:0,

  /*
    연결 세대와 현재 권한 호스트 세대를 따로 기록한다.
    같은 플레이어가 재접속해도 새 연결로 구분해
    이전 호스트의 재접속으로 인한 이중 호스트를 막는다.
  */
  hostSessionId:null,
  connectionStartedAt:0,
  connectedAt:0,
  lastPresenceAt:0,
  networkBackoffUntil:0,
  lastReconnectReason:"",

  /*
    v67 로드아웃 동기화
    클라이언트가 상점에서 무기/색상 등을 바꾸면
    호스트에게 변경 세대를 보내고,
    오래된 호스트 스냅샷이 새 로컬 설정을 되돌리지 못하게 한다.
  */
  localLoadoutRevision:0,
  lastLoadoutAck:0,
  loadoutDebounceTimer:0,

  /*
    v77
    - 로드아웃은 playerId별 완전 분리
    - 돈만 호스트 권위의 파티 공용 재화
    - 레벨업 선택 중에는 멀티 전투 전체 일시정지
  */
  loadoutByPlayerId:new Map(),
  pendingMoneyRequests:new Map(),
  pendingMoneyActionKeys:new Set(),
  processedMoneyRequests:new Map(),
  moneyRequestSeq:0,
  levelUpPauseOwners:new Set(),
  levelUpPaused:false

};

/* =========================================================
   비
========================================================= */

const rainDrops=[];

const rainSplashes=[];

function resetRainDrop(
  drop,
  randomY=true
){

  drop.depth=
    random(
      .15,
      1
    );

  drop.x=
    random(
      -180,
      WIDTH+
      220
    );

  drop.y=
    randomY
      ?
      random(
        -HEIGHT,
        HEIGHT
      )
      :
      random(
        -220,
        -20
      );

  drop.length=
    lerp(
      38,
      105,
      drop.depth
    );

  drop.width=
    lerp(
      .25,
      .8,
      drop.depth
    );

  drop.speed=
    lerp(
      600,
      1450,
      drop.depth
    );

  drop.wind=
    lerp(
      -45,
      -115,
      drop.depth
    );

}

function updateRain(
  dt
){

  if(
    weather!==
      "rain" &&
    weather!==
      "heavyRain"
  ){

    rainDrops.length=
      0;

    rainSplashes.length=
      0;

    return;

  }

  const mode=
    GRAPHICS_MODES[graphicsMode] ||
    GRAPHICS_MODES.normal;

  if(mode.rainScale<=0){
    rainDrops.length=0;
    rainSplashes.length=0;
    return;
  }

  const baseWanted=
    weather===
    "heavyRain"
      ?
      (
        IS_MOBILE
          ?
          110
          :
          220
      )
      :
      (
        IS_MOBILE
          ?
          60
          :
          130
      );

  const wanted=
    Math.max(
      8,
      Math.floor(
        baseWanted*
        mode.rainScale
      )
    );

  while(
    rainDrops.length<
    wanted
  ){

    const drop={};

    resetRainDrop(
      drop
    );

    rainDrops.push(
      drop
    );

  }

  if(
    rainDrops.length>
    wanted
  ){

    rainDrops.length=
      wanted;

  }

  for(
    const drop
    of rainDrops
  ){

    drop.x +=
      drop.wind*
      dt;

    drop.y +=
      drop.speed*
      dt;

    if(
      drop.y>
      HEIGHT+
      120
    ){

      if(
        drop.depth>
          .65 &&
        Math.random()<
          .18 &&
        rainSplashes.length<
          50
      ){

        rainSplashes.push({

          x:
            drop.x,

          y:
            random(
              HEIGHT*
              .58,
              HEIGHT*
              .94
            ),

          size:
            random(
              3,
              8
            ),

          life:.2,

          maxLife:.2

        });

      }

      resetRainDrop(
        drop,
        false
      );

    }

  }

  for(
    let i=
      rainSplashes.length-
      1;
    i>=0;
    i--
  ){

    rainSplashes[i].life -=
      dt;

    if(
      rainSplashes[i].life<=
      0
    ){

      rainSplashes.splice(
        i,
        1
      );

    }

  }

}

/* =========================================================
   플레이어
========================================================= */

function createPlayer(
  id,
  nickname,
  job,
  local=false,
  prestigeOverride=null
){

  let maxHp=
    120;

  let speed=
    185;

  let damageMult=
    1;

  let armor=
    0;

  let regen=
    0;

  let pickupRange=
    60;

  if(
    job===
    "soldier"
  ){

    damageMult *=
      1.15;

  }

  if(
    job===
    "student"
  ){

    speed *=
      1.14;

    pickupRange *=
      1.6;

  }

  if(
    job===
    "courier"
  ){

    speed *=
      1.34;

    maxHp *=
      .78;

  }

  if(
    job===
    "guard"
  ){

    armor=
      .2;

  }

  if(
    job===
    "medic"
  ){

    regen=
      1.2;

  }

  if(
    job===
    "firefighter"
  ){

    maxHp *=
      1.18;

  }

  const effectivePrestige=
    prestigeOverride===
      null
      ?
      (
        local
          ?
          Math.max(
            0,
            Math.floor(
              Number(
                save.prestige
              ) ||
              0
            )
          )
          :
          0
      )
      :
      Math.max(
        0,
        Math.floor(
          Number(
            prestigeOverride
          ) ||
          0
        )
      );

  const prestigeBonuses=
    getPrestigeBonuses(
      {
        prestige:
          effectivePrestige
      }
    );

  maxHp *=
    prestigeBonuses.maxHpMultiplier;

  speed *=
    prestigeBonuses.speedMultiplier;

  damageMult *=
    prestigeBonuses.damageMultiplier;

  const prestigeShield=
    prestigeBonuses.startShield;

  return{

    id,
    nickname,
    job,
    local,

    prestige:
      effectivePrestige,

    gender:
      local ? (save.gender || "male") : "male",

    /*
      v74:
      모든 플레이어는 매 판 정찰 드론 1마리 상태에서 시작한다.
      펫 구매/장착은 현재 판에서만 유지된다.
    */
    petIds:[
      "drone"
    ],

    petId:
      "drone",

    ownedPets:[
      "drone"
    ],

    petStates:{},

    /*
      첫 번째 펫 호환 필드.
      기존 네트워크/렌더 코드와의 호환을 위해 유지한다.
    */
    petX:0,
    petY:0,
    petAngle:0,
    petFireTimer:0,
    petHealTimer:0,

    /* 근접 무기는 매 판 새로 시작하며 이전 판 장착 상태를 유지하지 않는다. */
    meleeWeapon:
      "wornSword",

    ownedMelee:[
      "wornSword"
    ],

    /*
      멀티플레이에서는 각 플레이어의 진화 상태가 서로 다를 수 있다.
      기존 코드는 전역 save.unlockedEvolutions를 사용해
      호스트의 진화 상태가 모든 플레이어에게 적용될 수 있었다.
    */
    unlockedEvolutions:{},

    _loadoutRevision:0,

    meleeCooldown:0,
    meleeFlash:0,

    x:
      random(
        -40,
        40
      ),

    y:
      random(
        -40,
        40
      ),

    angle:0,

    radius:16,

    hp:
      maxHp,

    maxHp,

    shield:
      (
        job===
        "guard"
          ?
          35
          :
          0
      )+
      prestigeShield,

    maxShield:
      (
        job===
        "guard"
          ?
          35
          :
          0
      )+
      prestigeShield,

    speed,
    damageMult,
    armor,
    regen,
    pickupRange,

    level:1,

    xp:0,

    nextXp:60,

    kills:0,

    headshots:0,

    shots:0,

    hits:0,

    combo:0,

    maxCombo:0,

    comboTimer:0,

    damageTaken:0,

    revives:0,

    ultimate:0,

    fireTimer:0,

    muzzleTimer:0,

    dashCooldown:0,

    invincible:0,

    motion:0,

    /*
      보유 무기 목록.
      화면의 무기 슬롯 기능은 제거되었고,
      상점에서 원하는 무기 하나를 장착한다.
    */
    weaponSlots:[
      "pistol"
    ],

    activeSlot:0,

    weaponLevels:{

      pistol:0,
      revolver:0,
      machinePistol:0,
      smg:0,
      shotgun:0,
      doubleBarrel:0,
      autoShotgun:0,
      carbine:0,
      rifle:0,
      burst:0,
      lmg:0,
      dmr:0,
      crossbow:0,
      sniper:0,
      minigun:0,
      grenadeLauncher:0,
      tesla:0,
      plasma:0,
      laserRifle:0,
      gaussRifle:0,
      launcher:0,
      rainbowCopy:0,
      swarmSmg:0,
      railgun:0,
      catastrophe:0,
      thunderstorm:0,
      infernoCycler:0,
      voidLance:0,
      stormReaper:0,
      solarFlare:0,
      aegisBreaker:0,
      hellstorm:0,
      rainbow:10

    },

    weaponColors:{
      pistol:"power",
      revolver:"power",
      machinePistol:"power",
      smg:"power",
      shotgun:"power",
      doubleBarrel:"power",
      autoShotgun:"power",
      carbine:"power",
      rifle:"power",
      burst:"power",
      lmg:"power",
      dmr:"power",
      crossbow:"power",
      sniper:"power",
      minigun:"power",
      grenadeLauncher:"power",
      tesla:"power",
      plasma:"power",
      laserRifle:"power",
      gaussRifle:"power",
      launcher:"power",
      rainbowCopy:"power",
      swarmSmg:"power",
      railgun:"power",
      catastrophe:"power",
      thunderstorm:"power",
      infernoCycler:"power",
      voidLance:"power",
      stormReaper:"power",
      solarFlare:"power",
      aegisBreaker:"power",
      hellstorm:"power",
      rainbow:"rainbow"
    },

    buffs:{

      damage:0,

      rate:0,

      pierce:0,

      crit:0

    },

    downed:false,

    dead:false,

    downTimer:0,

    reviveProgress:0

  };

}

/* =========================================================
   직업
========================================================= */

function renderJobs(){

  ui.jobGrid.innerHTML=
    "";

  const prestigeBonuses=
    getPrestigeBonuses();

  ui.coreText.textContent=
    `💎 프리즘 ${formatNumber(save.prism)} · 환생 ★${save.prestige}`+
    ` · 경험치 ×${prestigeBonuses.xpMultiplier.toFixed(2)}`+
    ` · 최대 체력 +${Math.round((prestigeBonuses.maxHpMultiplier-1)*100)}%`+
    ` · 공격력 +${Math.round((prestigeBonuses.damageMultiplier-1)*100)}%`+
    ` · 펫 ${prestigeBonuses.petSlots}칸`;

  for(
    const [
      id,
      job
    ]
    of Object.entries(
      JOBS
    )
  ){

    const owned=
      save.ownedJobs.includes(
        id
      );

    const card=
      document.createElement(
        "div"
      );

    card.className=
      "job-card";

    if(
      id===
      save.selectedJob
    ){

      card.classList.add(
        "selected"
      );

    }

    if(
      !owned
    ){

      card.classList.add(
        "locked"
      );

    }

    const title=
      document.createElement(
        "h3"
      );

    title.textContent=
      job.name;

    const description=
      document.createElement(
        "p"
      );

    description.textContent=
      `${job.desc} · 궁극기 2종: ${job.ultimates.map(item=>item.name).join(" / ")}`;

    const button=
      document.createElement(
        "button"
      );

    button.className=
      "btn";

    button.textContent=
      owned
        ?
        (
          id===
          save.selectedJob
            ?
            "선택됨"
            :
            "선택"
        )
        :
        `${job.cost} 프리즘`;

    button.addEventListener(
      "click",
      () => {

        if(owned){

          save.selectedJob=
            id;

          persist();

          renderJobs();

          return;

        }

        if(
          save.prism<
          job.cost
        ){

          showMessage(
            "프리즘 부족"
          );

          return;

        }

        save.prism -=
          job.cost;

        save.ownedJobs.push(
          id
        );

        save.selectedJob=
          id;

        persist();

        renderJobs();

      }
    );

    card.append(
      title,
      description,
      button
    );

    ui.jobGrid.append(
      card
    );

  }

}

/* =========================================================
   닉네임
========================================================= */

function saveNickname(){

  const previousNickname=save.nickname;

  const nickname=
    safeText(
      ui.nicknameInput.value,
      16
    );

  if(
    nickname.length<
    2
  ){

    ui.nicknameStatus.textContent=
      "닉네임은 2~16자로 입력하세요.";

    return false;

  }

  save.nickname=
    nickname;

  persist();

  ui.nicknameInput.value=
    nickname;

  ui.nicknameHud.textContent=
    nickname;

  ui.nicknameStatus.textContent=
    `✅ 닉네임 저장 완료: ${nickname}`;

  if(previousNickname&&previousNickname!==nickname){
    syncRankingNicknameChange(previousNickname,nickname).catch(error=>console.warn("랭킹 닉네임 갱신 오류",error));
  }

  return true;

}

function requireNickname(){

  if(
    !save.nickname ||
    save.nickname.length<
      2
  ){

    throw new Error(
      "먼저 닉네임을 저장하세요."
    );

  }

}

/* =========================================================
   AUTO
========================================================= */

function updateAutoUI(){

  $("autoToggle")
    .classList
    .toggle(
      "on",
      autoMode
    );

}

function setAuto(
  enabled
){

  /*
    v107: AUTO는 메뉴에서 설정을 확인할 수만 있고,
    게임이 시작된 뒤에는 어떤 입력 경로로도 켜지지 않는다.
  */
  if(
    state!==
      "menu"
  ){

    autoMode=false;
    save.autoMode=false;
    persist();
    updateAutoUI();

    if(
      enabled
    ){

      showMessage(
        "AUTO 사용 불가",
        "AUTO는 게임 중에 사용할 수 없습니다."
      );

    }

    return false;

  }

  autoMode=
    Boolean(
      enabled
    );

  save.autoMode=
    autoMode;

  persist();

  updateAutoUI();

  if(
    state===
      "playing" &&
    autoMode
  ){

    runUsedAuto=
      true;

    multiplayer.teamUsedAuto=
      true;

    if(
      multiplayer.active
    ){

      sendRoomEvent(
        "auto_used",
        {}
      );

    }

    showMessage(
      "AUTO 사용",
      "이번 게임은 랭킹에서 제외됩니다."
    );

  }

}

/* =========================================================
   관리자
========================================================= */

let adminOpenContext=
  "menu";

let adminPausedByPanel=
  false;

function adminRunActive(){

  return Boolean(
    player
  ) &&
  (
    state===
      "playing" ||
    state===
      "waveComplete"
  );

}

function markAdminUsed(){

  if(
    adminRunActive()
  ){

    runAdminUsed=
      true;

    multiplayer.teamAdminUsed=
      true;

    if(
      multiplayer.active
    ){
      sendRoomEvent(
        "admin_used",
        {},
        {
          silent:true
        }
      );
    }

  }

}

function updateAdminButton(){

  const button=
    $("adminFloatingButton");

  if(
    !button
  ){
    return;
  }

  button.style.display=
    adminMode
      ?
      "block"
      :
      "none";

}

function setMultiplayerAdminPause(
  enabled
){

  if(
    !multiplayer.active ||
    !multiplayer.isHost
  ){
    return;
  }

  multiplayer.adminPaused=
    Boolean(
      enabled
    );

  sendRoomEvent(
    "admin_pause",
    {
      paused:
        Boolean(
          enabled
        )
    },
    {
      silent:true
    }
  );

}

function pauseForAdminAccess(){

  if(
    state!==
      "playing"
  ){
    return;
  }

  /*
    멀티 참가자가 로컬만 멈추면 호스트와 상태가 어긋난다.
    멀티 전투 전체 일시정지는 호스트 관리자만 수행한다.
  */
  if(
    multiplayer.active &&
    !multiplayer.isHost
  ){
    return;
  }

  if(
    !paused
  ){
    paused=
      true;

    adminPausedByPanel=
      true;

    setMultiplayerAdminPause(
      true
    );
  }

}

function resumeAfterAdminClose(){

  if(
    !adminPausedByPanel
  ){
    return;
  }

  adminPausedByPanel=
    false;

  setMultiplayerAdminPause(
    false
  );

  if(
    state===
      "playing" &&
    ui.pauseMenu.style.display!==
      "flex"
  ){
    paused=
      false;
  }

}

function refreshAdminPanelContext(){

  const runActive=
    adminRunActive();

  const restricted=
    runActive &&
    multiplayer.active &&
    !multiplayer.isHost;

  adminOpenContext=
    runActive
      ?
      "combat"
      :
      "menu";

  const menuSection=
    $("adminMenuSection");

  const combatSection=
    $("adminCombatSection");

  const restrictedSection=
    $("adminRestrictedSection");

  if(
    menuSection
  ){
    menuSection.style.display=
      runActive
        ?
        "none"
        :
        "grid";
  }

  if(
    combatSection
  ){
    combatSection.style.display=
      runActive &&
      !restricted
        ?
        "grid"
        :
        "none";
  }

  if(
    restrictedSection
  ){
    restrictedSection.classList.toggle(
      "hidden",
      !restricted
    );
  }

  const status=
    $("adminContextStatus");

  if(
    status
  ){
    status.textContent=
      restricted
        ?
        "멀티플레이 참가자 · 전투 관리자 기능은 호스트만 사용할 수 있습니다."
        :
        runActive
          ?
          "전투 관리자 · 현재 전투에 필요한 기능만 표시 중 · 게임 일시정지"
          :
          "메뉴 관리자 · 영구 진행도와 프로필 기능만 표시 중";
  }

  const profileInput=
    $("adminProfileLevelInput");

  if(
    profileInput
  ){
    profileInput.value=
      getProfileStats().level;
  }

  const runLevelInput=
    $("adminRunLevelInput");

  if(
    runLevelInput &&
    player
  ){
    runLevelInput.value=
      player.level||
      1;
  }

}

function openAdminPanel(){

  pauseForAdminAccess();

  refreshAdminPanelContext();

  showOverlay(
    ui.adminPanel
  );

}

function closeAdminPanel(){

  hideOverlay(
    ui.adminPanel
  );

  resumeAfterAdminClose();

}

function openAdminLogin(){

  pauseForAdminAccess();

  if(adminMode){

    openAdminPanel();

    return;

  }

  $("adminPasswordInput").value=
    "";

  $("adminLoginStatus").textContent=
    "";

  showOverlay(
    ui.adminLogin
  );

}

function closeAdminLogin(){

  hideOverlay(
    ui.adminLogin
  );

  resumeAfterAdminClose();

}

function loginAdmin(){

  const password=
    $("adminPasswordInput").value;

  if(
    password!==
    DEV_PASSWORD
  ){

    $("adminLoginStatus").textContent=
      "비밀번호가 틀렸습니다.";

    return;

  }

  adminMode=
    true;

  updateAdminButton();

  hideOverlay(
    ui.adminLogin
  );

  openAdminPanel();

  showMessage(
    "ADMIN MODE"
  );

}

function adminRequireRun(){

  if(
    !adminRunActive()
  ){

    showMessage(
      "게임 시작 필요"
    );

    return false;

  }

  if(
    multiplayer.active &&
    !multiplayer.isHost
  ){

    showMessage(
      "호스트 전용 기능",
      "멀티플레이 전투 관리자 기능은 방장만 사용할 수 있습니다."
    );

    return false;

  }

  markAdminUsed();

  return true;

}

function runNextXpForLevel(
  level
){

  const target=
    clamp(
      Math.floor(
        Number(
          level
        )||
        1
      ),
      1,
      9999
    );

  let nextXp=
    60;

  for(
    let current=1;
    current<
      target;
    current++
  ){
    nextXp=
      Math.floor(
        nextXp*
        1.18+
        15
      );
  }

  return nextXp;

}

function setAdminProfileLevel(
  level
){

  const target=
    clamp(
      Math.floor(
        Number(
          level
        )||
        1
      ),
      1,
      9999
    );

  save.profileXp=
    (
      target-
      1
    )*
    PROFILE_POINTS_PER_LEVEL;

  persist();

  refreshProfileSummary();
  renderJobs();

  const input=
    $("adminProfileLevelInput");

  if(
    input
  ){
    input.value=
      target;
  }

  showMessage(
    "프로필 레벨 변경",
    `LV. ${target}`
  );

}

function setAdminRunLevel(
  level
){

  if(
    !adminRequireRun()
  ){
    return;
  }

  const target=
    clamp(
      Math.floor(
        Number(
          level
        )||
        1
      ),
      1,
      9999
    );

  player.level=
    target;

  player.xp=
    0;

  player.nextXp=
    runNextXpForLevel(
      target
    );

  pendingLevelUps=
    0;

  hideOverlay(
    ui.levelUp
  );

  const input=
    $("adminRunLevelInput");

  if(
    input
  ){
    input.value=
      target;
  }

  if(
    multiplayer.active
  ){
    multiplayer.snapshotTimer=
      0;
  }

  showMessage(
    "전투 레벨 변경",
    `LV. ${target}`
  );

}


/* =========================================================
   무기
========================================================= */

function getWeaponId(
  owner=player
){

  if(!owner){

    return "pistol";

  }

  if(
    multiplayer.active &&
    !multiplayer.isHost &&
    owner.local===false &&
    owner._netWeaponId &&
    WEAPONS[
      owner._netWeaponId
    ]
  ){
    return owner._netWeaponId;
  }

  return (
    owner.weaponSlots[
      owner.activeSlot
    ] ||
    "pistol"
  );

}

const GLOBAL_WEAPON_DAMAGE_MULTIPLIER=
  .66;

const BOSS_WEAPON_DAMAGE_MULTIPLIER=
  .58;

const BOSS_WEAKPOINT_DAMAGE_MULTIPLIER=
  1.45;

function getWeaponStats(
  owner,
  id
){

  const base=
    WEAPONS[id] ||
    WEAPONS.pistol;

  if(
    id===
    "rainbow"
  ){
    return{
      ...base
    };
  }

  const level=
    owner.weaponLevels[id] ||
    0;

  const evolved=
    Boolean(
      owner?.unlockedEvolutions?.[id]
    );

  const result={
    ...base,
    damage:
      base.damage*
      GLOBAL_WEAPON_DAMAGE_MULTIPLIER*
      (
        1+
        level*
        .08
      )
  };

  if(evolved){
    result.damage *= 1.20;
    result.rate *= 1.08;
    result.pierce += 1;

    if(id==="smg"){
      result.pellets=2;
      result.spread=.14;
    }

    if(id==="shotgun"){
      result.pellets+=3;
    }

    if(id==="rifle"){
      result.rate*=1.25;
      result.pierce+=2;
    }

    if(id==="sniper"){
      result.damage*=1.3;
      result.pierce+=5;
    }

    if(id==="launcher"){
      result.blast+=60;
    }
  }

  return result;

}

/* =========================================================
   효과
========================================================= */

function addParticle(
  particle
){

  const mode=
    GRAPHICS_MODES[graphicsMode] ||
    GRAPHICS_MODES.normal;

  const multiplayerCount=
    multiplayer.active
      ?
      Math.max(
        1,
        multiplayer.members.size ||
        players.size ||
        1
      )
      :
      1;

  const multiplayerParticleScale=
    multiplayerCount>=4
      ?
      .48
      :
      multiplayerCount===3
        ?
        .64
        :
        multiplayerCount===2
          ?
          .38
          :
          1;

  const cap=
    Math.max(
      26,
      Math.floor(
        MAX_PARTICLES*
        mode.particleScale*
        multiplayerParticleScale
      )
    );

  if(
    particles.length>=
    cap
  ){
    return false;
  }

  particles.push(
    particle
  );

  return true;

}

function addFloatingText(
  x,
  y,
  text,
  color="#fff",
  size=13
){

  if(
    floatingTexts.length>=
    MAX_FLOATING_TEXTS
  ){

    return;

  }

  floatingTexts.push({

    x,
    y,
    text,
    color,
    size,

    life:.7,

    maxLife:.7

  });

}

function createBlood(
  enemy
){

  const count=
    IS_MOBILE
      ?
      4
      :
      7;

  for(
    let i=0;
    i<count;
    i++
  ){

    addParticle({

      type:"blood",

      x:
        enemy.x,

      y:
        enemy.y,

      vx:
        random(
          -90,
          90
        ),

      vy:
        random(
          -90,
          90
        ),

      life:
        random(
          .25,
          .6
        ),

      maxLife:.6,

      color:"#661622"

    });

  }

}

function createExplosionVisual(
  x,
  y,
  radius
){

  const mode=GRAPHICS_MODES[graphicsMode] || GRAPHICS_MODES.normal;
  const r=Math.min(Math.max(radius,20),220);

  addParticle({
    type:"explosion",
    x,y,
    radius:r,
    life:mode.detail>=5?.62:.48,
    maxLife:mode.detail>=5?.62:.48
  });

  addParticle({
    type:"flash",
    x,y,
    radius:r*(mode.detail>=5?.95:.7),
    color:"#fff8cf",
    life:.11,
    maxLife:.11
  });

  addParticle({
    type:"shockwave",
    x,y,
    radius:r*(mode.detail>=5?1.55:1.2),
    color:"#ff9f43",
    life:mode.detail>=5?.68:.5,
    maxLife:mode.detail>=5?.68:.5,
    width:mode.detail>=5?11:8
  });

  if(mode.detail>=2){
    addParticle({
      type:"fireball",
      x,y,
      radius:r*.72,
      life:.44,
      maxLife:.44
    });
  }

  const sparks=mode.detail===0?2:Math.round(8+mode.detail*6);
  for(let i=0;i<sparks;i++){
    const angle=random(0,Math.PI*2);
    const speed=random(r*1.4,r*(mode.detail>=5?4.2:3.1));
    addParticle({
      type:"spark",
      x,y,
      vx:Math.cos(angle)*speed,
      vy:Math.sin(angle)*speed,
      size:random(1.5,mode.detail>=5?6:4.5),
      color:Math.random()<.45?"#fff0a0":Math.random()<.7?"#ffd36a":"#ff5b2c",
      life:random(.22,mode.detail>=5?.72:.48),
      maxLife:mode.detail>=5?.72:.48
    });
  }

  if(mode.detail>=3){
    const debrisCount=Math.round(3+mode.detail*2.5);
    for(let i=0;i<debrisCount;i++){
      const angle=random(0,Math.PI*2);
      const speed=random(r*.8,r*2.2);
      addParticle({
        type:"debris",
        x,y,
        vx:Math.cos(angle)*speed,
        vy:Math.sin(angle)*speed,
        gravity:random(120,230),
        rotation:random(0,Math.PI*2),
        spin:random(-9,9),
        size:random(2,6),
        color:Math.random()<.5?"#44261d":"#7c3a22",
        life:random(.45,.95),
        maxLife:.95
      });
    }
  }

  if(mode.detail>=2){
    const smokeCount=Math.round(3+mode.detail*3);
    for(let i=0;i<smokeCount;i++){
      addParticle({
        type:"smoke",
        x:x+random(-r*.24,r*.24),
        y:y+random(-r*.24,r*.24),
        vx:random(-30,30),
        vy:random(-45,-8),
        size:random(r*.10,r*.28),
        grow:random(20,mode.detail>=5?55:38),
        color:Math.random()<.5?"#302b29":"#59453a",
        life:random(.65,mode.detail>=5?1.45:1.05),
        maxLife:mode.detail>=5?1.45:1.05
      });
    }
  }

  if(mode.detail>=5){
    for(let i=0;i<14;i++){
      const angle=random(0,Math.PI*2);
      addParticle({
        type:"ember",
        x:x+random(-r*.15,r*.15),
        y:y+random(-r*.15,r*.15),
        vx:Math.cos(angle)*random(30,160),
        vy:Math.sin(angle)*random(30,160)-70,
        size:random(1.5,3.8),
        color:Math.random()<.5?"#ffd45c":"#ff5d2d",
        life:random(.55,1.25),
        maxLife:1.25
      });
    }
  }

  camera.shake=Math.max(camera.shake,Math.min(mode.detail>=5?22:16,r/12));
  playSfx("explosion",{radius:r});
}

function createHitEffect(x,y,color="#fff",strong=false){
  const mode=GRAPHICS_MODES[graphicsMode] || GRAPHICS_MODES.normal;
  const count=mode.detail===0 ? 1 : strong ? 9 : 4;

  for(let i=0;i<count;i++){
    const angle=random(0,Math.PI*2);
    const speed=random(strong?90:45,strong?240:125);
    addParticle({
      type:"spark",
      x,
      y,
      vx:Math.cos(angle)*speed,
      vy:Math.sin(angle)*speed,
      size:random(1.2,strong?4.8:3),
      color,
      life:random(.12,.32),
      maxLife:.32
    });
  }
}

function createBurnBurst(enemy){
  const mode=GRAPHICS_MODES[graphicsMode] || GRAPHICS_MODES.normal;
  const count=mode.detail===0 ? 2 : 7+mode.detail*3;

  addParticle({
    type:"burnAura",
    x:enemy.x,
    y:enemy.y,
    radius:enemy.radius*1.25,
    life:.55,
    maxLife:.55,
    color:"#ff5a25"
  });

  for(let i=0;i<count;i++){
    addParticle({
      type:"flame",
      x:enemy.x+random(-enemy.radius*.7,enemy.radius*.7),
      y:enemy.y+random(-enemy.radius*.45,enemy.radius*.5),
      vx:random(-30,30),
      vy:random(-115,-42),
      size:random(4,mode.detail>=5?15:10),
      color:Math.random()<.35?"#fff29a":Math.random()<.7?"#ff9a31":"#ff4424",
      life:random(.3,mode.detail>=5?.85:.6),
      maxLife:mode.detail>=5?.85:.6
    });
  }

  if(mode.detail>=2){
    const embers=4+mode.detail*2;
    for(let i=0;i<embers;i++){
      addParticle({
        type:"ember",
        x:enemy.x+random(-enemy.radius*.5,enemy.radius*.5),
        y:enemy.y+random(-enemy.radius*.4,enemy.radius*.4),
        vx:random(-45,45),
        vy:random(-130,-45),
        size:random(1,3.2),
        color:Math.random()<.5?"#ffd451":"#ff5b27",
        life:random(.45,1.05),
        maxLife:1.05
      });
    }
  }

  if(mode.detail>=4){
    addParticle({
      type:"smoke",
      x:enemy.x+random(-6,6),
      y:enemy.y-enemy.radius*.4,
      vx:random(-12,12),
      vy:random(-55,-24),
      size:random(8,16),
      grow:24,
      color:"#2f2927",
      life:.85,
      maxLife:.85
    });
  }

  playSfx("burn");
}

function createMuzzleEffect(owner,color="#ffe8a6"){
  const angle=owner.angle;
  addParticle({
    type:"muzzle",
    x:owner.x+Math.cos(angle)*31,
    y:owner.y+Math.sin(angle)*31,
    angle,
    color,
    size:random(12,22),
    life:.065,
    maxLife:.065
  });
}

function getMeleeVisualColor(owner){
  if(!owner) return "#fff0b0";

  if(owner.meleeWeapon!=="lightsaber"){
    return ({
      knife:"#e8f6ff",
      wornSword:"#b9a88d",
      machete:"#ffd59a",
      katana:"#d9f5ff",
      axe:"#ff7755",
      shockBaton:"#6deaff"
    })[owner.meleeWeapon] || "#fff0b0";
  }

  const weaponId=getWeaponId(owner);
  const colorType=owner.weaponColors?.[weaponId] || "power";

  if(colorType==="rainbow" || weaponId==="rainbow"){
    return `hsl(${performance.now()/4%360} 100% 68%)`;
  }

  return COLORS.find(item=>item.type===colorType)?.hex || "#f1f7ff";
}

function createMeleeEffect(owner,melee){
  const mode=GRAPHICS_MODES[graphicsMode] || GRAPHICS_MODES.normal;
  const color=getMeleeVisualColor(owner);
  const id=owner.meleeWeapon;
  const heavy=id==="axe";
  const katana=id==="katana";
  const saber=id==="lightsaber";
  const worn=id==="wornSword";

  const width=
    saber ? 18 :
    heavy ? 20 :
    katana ? 9 :
    id==="machete" ? 14 :
    worn ? 11 :
    9;

  const life=
    saber ? .38 :
    katana ? .30 :
    heavy ? .32 :
    .24;

  addParticle({
    type:"slash",
    x:owner.x,
    y:owner.y,
    angle:owner.angle,
    range:melee.range,
    arc:melee.arc,
    width,
    color,
    life,
    maxLife:life
  });

  addParticle({
    type:"slashWave",
    x:owner.x,
    y:owner.y,
    angle:owner.angle,
    range:melee.range*(heavy?1.08:saber?1.18:katana?1.12:1),
    arc:melee.arc*(heavy?.88:katana?.82:1),
    color,
    life:saber?.46:katana?.38:.34,
    maxLife:saber?.46:katana?.38:.34
  });

  if(katana){
    /* 발도 순간의 얇고 긴 2차 검기 */
    addParticle({
      type:"slashWave",
      x:owner.x+Math.cos(owner.angle)*18,
      y:owner.y+Math.sin(owner.angle)*18,
      angle:owner.angle+.055,
      range:melee.range*1.28,
      arc:melee.arc*.58,
      color:"#f4fdff",
      life:.27,
      maxLife:.27
    });
  }

  if(saber){
    /* 광선검은 현재 총기 색상을 그대로 받아 다층 에너지 잔상을 만든다. */
    for(let layer=0;layer<(mode.detail>=6?4:2);layer++){
      addParticle({
        type:"slashWave",
        x:owner.x,
        y:owner.y,
        angle:owner.angle+random(-.035,.035),
        range:melee.range*(1.05+layer*.08),
        arc:melee.arc*(.96-layer*.06),
        color,
        life:.28+layer*.05,
        maxLife:.28+layer*.05
      });
    }

    addParticle({
      type:"shockwave",
      x:owner.x+Math.cos(owner.angle)*melee.range*.72,
      y:owner.y+Math.sin(owner.angle)*melee.range*.72,
      radius:72,
      color,
      width:8,
      life:.36,
      maxLife:.36
    });
  }

  if(mode.detail>=2){
    const sparks=
      saber ? 18+mode.detail*2 :
      katana ? 10+mode.detail :
      heavy ? 12 :
      id==="machete" ? 8 :
      worn ? 7 :
      5;

    for(let i=0;i<sparks;i++){
      const spread=random(-melee.arc*.48,melee.arc*.48);
      const angle=owner.angle+spread;
      const dist=random(melee.range*.35,melee.range*.98);
      addParticle({
        type:saber && i%3===0 ? "ember" : "spark",
        x:owner.x+Math.cos(angle)*dist,
        y:owner.y+Math.sin(angle)*dist,
        vx:Math.cos(angle)*random(60,saber?260:180)+random(-40,40),
        vy:Math.sin(angle)*random(60,saber?260:180)+random(-40,40),
        size:random(1.2,heavy?5:saber?4.5:3.5),
        color:worn && Math.random()<.5 ? "#8a6d49" : color,
        life:random(.14,saber?.52:.38),
        maxLife:saber?.52:.38
      });
    }
  }

  if(heavy){
    addParticle({
      type:"shockwave",
      x:owner.x+Math.cos(owner.angle)*melee.range*.62,
      y:owner.y+Math.sin(owner.angle)*melee.range*.62,
      radius:58,
      color:"#ff865f",
      width:7,
      life:.34,
      maxLife:.34
    });
  }

  if(id==="shockBaton"){
    addParticle({
      type:"shockwave",
      x:owner.x+Math.cos(owner.angle)*melee.range*.55,
      y:owner.y+Math.sin(owner.angle)*melee.range*.55,
      radius:48,
      color:"#69e8ff",
      width:5,
      life:.28,
      maxLife:.28
    });

    const arcs=mode.detail>=5?7:4;
    for(let i=0;i<arcs;i++){
      addParticle({
        type:"electricArc",
        x:owner.x+Math.cos(owner.angle)*melee.range*.35,
        y:owner.y+Math.sin(owner.angle)*melee.range*.35,
        angle:owner.angle+random(-.6,.6),
        length:random(35,82),
        color:"#72efff",
        life:random(.12,.24),
        maxLife:.24
      });
    }
  }
}



/* =========================================================
   플레이어 피해
========================================================= */

function damagePlayer(
  target,
  amount
){

  if(
    !target ||
    target.dead ||
    target.invincible>
      0
  ){

    return;

  }

  if(
    target.local &&
    adminInvincible
  ){

    return;

  }

  let damage=
    amount*
    (
      1-
      target.armor
    );

  if(
    target.shield>
    0
  ){

    const absorbed=
      Math.min(
        damage,
        target.shield
      );

    target.shield -=
      absorbed;

    damage -=
      absorbed;

  }

  if(
    damage>
    0
  ){

    target.hp -=
      damage;

    target.damageTaken +=
      damage;

  }

  target.invincible=
    .17;

  camera.shake=
    Math.max(
      camera.shake,
      7
    );

  if(target.local){
    playSfx("hurt");
  }

  if(
    target.hp>
    0
  ){

    return;

  }

  if(
    multiplayer.active
  ){

    target.hp=
      0;

    target.downed=
      true;

    target.downTimer=
      12;

    return;

  }

  target.hp=
    0;

  target.dead=
    true;

  finishRun();

}

/* =========================================================
   적 피해
========================================================= */

function damageEnemy(
  enemy,
  amount,
  owner,
  options={}
){

  if(
    !enemy ||
    enemy.dead
  ){

    return false;

  }

  const damage=
    Math.max(
      .01,
      Number(
        amount
      ) ||
      0
    );

  enemy.hp -=
    damage;

  enemy.hitFlash=
    .07;

  if(
    !options.silentText &&
    enemy.textCooldown<=
      0
  ){

    addFloatingText(
      enemy.x,
      enemy.y,
      Math.floor(
        damage
      ),
      options.color ||
      "#fff",
      options.size ||
      12
    );

    enemy.textCooldown=
      enemy.boss
        ?
        .1
        :
        .055;

  }

  if(owner){

    owner.ultimate=
      Math.min(
        100,
        owner.ultimate+
        damage*
        .02
      );

  }

  if(
    enemy.hp<=
    0
  ){

    killEnemy(
      enemy,
      owner ||
      player
    );

    return true;

  }

  return false;

}

/* =========================================================
   폭발

   중요:
   이 함수 안에는 bullet 변수가 절대로 없다.
========================================================= */

function explosion(
  x,
  y,
  radius,
  damage,
  owner,
  excludedEnemyId=null
){

  radius=
    Math.min(
      Math.max(
        Number(
          radius
        ) ||
        0,
        0
      ),
      180
    );

  createExplosionVisual(
    x,
    y,
    radius
  );

  if(
    damage<=
      0 ||
    radius<=
      0
  ){

    return;

  }

  let hitCount=
    0;

  for(
    const enemy
    of enemies
  ){

    if(
      hitCount>=
      MAX_EXPLOSION_TARGETS
    ){

      break;

    }

    if(
      !enemy ||
      enemy.dead ||
      enemy.id===
      excludedEnemyId
    ){

      continue;

    }

    const d=
      Math.hypot(
        enemy.x-
        x,
        enemy.y-
        y
      );

    if(
      d>=
      radius
    ){

      continue;

    }

    const multiplier=
      Math.max(
        .25,
        1-
        d/
        radius*
        .65
      );

    damageEnemy(
      enemy,
      damage*
      multiplier,
      owner,
      {
        silentText:true
      }
    );

    hitCount++;

  }

}

/* =========================================================
   처치
========================================================= */

function gainXp(
  owner,
  amount
){

  if(!owner){

    return;

  }

  owner.xp +=
    amount;

  let gainedLevels=
    0;

  while(
    owner.xp>=
    owner.nextXp
  ){

    owner.xp -=
      owner.nextXp;

    owner.level++;
    gainedLevels++;

    owner.nextXp=
      Math.floor(
        owner.nextXp*
        1.18+
        15
      );

    if(
      owner.local
    ){

      pendingLevelUps++;

    }

  }

  if(
    owner.local &&
    pendingLevelUps>
    0
  ){

    openLevelUp();

  }else if(
    gainedLevels>
      0 &&
    multiplayer.active &&
    multiplayer.isHost &&
    !owner.local
  ){

    setMultiplayerLevelUpPauseOwner(
      owner.id,
      true
    );

    sendCriticalRoomEvent(
      "level_up_offer",
      {
        to:
          owner.id,
        count:
          gainedLevels
      }
    );
  }

}

function killEnemy(
  enemy,
  owner
){

  if(
    !enemy ||
    enemy.dead
  ){

    return;

  }

  enemy.dead=
    true;

  createBlood(
    enemy
  );

  if(enemy.boss){
    playSfx("bossKill");
  }else{
    playSfx("kill");
  }

  if(owner){

    owner.kills++;

    if(owner.local){
      syncPersistentRunKills();
    }

    owner.combo++;

    owner.maxCombo=
      Math.max(
        owner.maxCombo,
        owner.combo
      );

    owner.comboTimer=
      3;

    /*
      능력 선택이 일반 적 2~3마리마다 너무 자주 뜨지 않도록
      현재 레벨의 필요 경험치를 기준으로 보상량을 맞춘다.
      일반 적 약 7~9마리, 엘리트 약 3마리, 보스 1마리 정도가
      한 번의 레벨업 기준이 된다.
    */
    const xpNeed=Math.max(1,owner.nextXp||60);
    const xpReward=
      enemy.boss
        ? xpNeed
        : enemy.elite
          ? Math.ceil(xpNeed/3)
          : Math.ceil(xpNeed/8);

    gainXp(
      owner,
      xpReward
    );

  }

  score +=
    getDifficultyAdjustedScore(
      enemy.boss
        ?
        3000
        :
        enemy.elite
          ?
          230
          :
          75
    );

  const killerWeaponId=
    owner ? getWeaponId(owner) : "pistol";

  const goldMultiplier=
    owner && owner.weaponColors[killerWeaponId]==="gold"
      ? 1.3
      : 1;

  money +=
    Math.floor(
      goldMultiplier*
      (
        enemy.boss
          ?
          600
          :
          enemy.elite
            ?
            55
            :
            15
      )*
      (
        ROUTES[
          currentRoute
        ]?.rewardMult ||
        1
      )*
      getMultiplayerMoneyMultiplier()
    );

  if(
    enemy.boss
  ){

    if(
      currentBoss &&
      currentBoss.id===
      enemy.id
    ){

      currentBoss=
        null;

    }

    evolutionCores++;

    showMessage(
      "BOSS ELIMINATED",
      "진화 프리즘 +1"
    );

  }

}

/* =========================================================
   사격
========================================================= */

function chooseRainbowEffect(){

  /*
    관리자 무기에서는 blast를 제외한다.
  */

  const safeColors=
    COLORS.filter(
      color =>
        color.type!==
        "blast"
    );

  return safeColors[
    Math.floor(
      Math.random()*
      safeColors.length
    )
  ].type;

}

function fireWeapon(
  owner,
  aimX,
  aimY
){

  if(
    !owner ||
    owner.dead ||
    owner.downed ||
    owner.fireTimer>
      0 ||
    bullets.length>=
      MAX_BULLETS
  ){

    return;

  }

  const id=
    getWeaponId(
      owner
    );

  if(
    id===
    "rainbow"
  ){

    markAdminUsed();

  }

  const weapon=
    getWeaponStats(
      owner,
      id
    );

  owner.fireTimer=
    1/
    Math.max(
      .1,
      weapon.rate*
      (
        1+
        owner.buffs.rate
      )
    );

  owner.muzzleTimer=
    .055;

  owner.angle=
    Math.atan2(
      aimY,
      aimX
    );

  owner.shots +=
    weapon.pellets;

  if(owner.local){
    playGunSound(id);
    createMuzzleEffect(
      owner,
      id==="tesla" || id==="thunderstorm"
        ? "#7ee9ff"
        : id==="plasma" || id==="rainbow"
          ? "#ff8cff"
          : "#ffe6a2"
    );
  }

  for(
    let i=0;
    i<weapon.pellets;
    i++
  ){

    if(
      bullets.length>=
      MAX_BULLETS
    ){

      break;

    }

    const angle=
      owner.angle+
      (
        runRandom()-
        .5
      )*
      weapon.spread;

    let damage=
      weapon.damage*
      owner.damageMult*
      (
        1+
        owner.buffs.damage
      );

    let colorType=
      owner.weaponColors[id] ||
      "power";

    if(
      id===
      "rainbow"
    ){

      colorType=
        chooseRainbowEffect();

    }

    if(
      colorType===
      "power"
    ){

      damage *=
        1.10;

    }

    const critical=
      runRandom()<
      (
        .05+
        owner.buffs.crit
      );

    if(critical){

      damage *=
        1.55;

    }

    const color=
      id===
      "rainbow"
        ?
        `hsl(${(performance.now()/4+i*80)%360} 100% 65%)`
        :
        (
          COLORS.find(
            item =>
              item.type===
              colorType
          )?.hex ||
          "#fff"
        );

    bullets.push({

      id:
        createId(),

      x:
        owner.x+
        Math.cos(
          angle
        )*
        25,

      y:
        owner.y+
        Math.sin(
          angle
        )*
        25,

      vx:
        Math.cos(
          angle
        )*
        weapon.speed,

      vy:
        Math.sin(
          angle
        )*
        weapon.speed,

      damage,

      radius:
        id===
        "launcher"
          ?
          6
          :
          3,

      life:1.7,

      ownerId:
        owner.id,

      weaponId:
        id,

      colorType,

      color,

      pierce:
        weapon.pierce+
        owner.buffs.pierce+
        (
          colorType===
          "pierce"
            ?
            2
            :
            0
        ),

      blast:
        weapon.blast ||
        0,

      chain:
        weapon.chain ||
        0,

      instantKill:
        Boolean(weapon.instantKill),

      split:false,

      /*
        반드시 모든 총알이 가진다.
      */

      hitIds:[],

      hitObjectiveIds:[]

    });

  }

}

/* =========================================================
   총알 피격
========================================================= */

function hitEnemy(
  enemy,
  bullet,
  owner
){

  if(
    !enemy ||
    !bullet ||
    enemy.dead
  ){

    return;

  }

  let damage=
    bullet.instantKill
      ?
      enemy.maxHp+enemy.hp+999999
      :
      bullet.damage;

  let textColor=
    "#fff";

  /*
    v80:
    보스가 몇 초 만에 녹는 것을 막기 위해
    총알 직접 피해에 보스 전용 감쇠를 적용한다.
    관리자 즉사 무기는 제외한다.
  */
  if(
    enemy.boss &&
    !bullet.instantKill
  ){
    damage *=
      BOSS_WEAPON_DAMAGE_MULTIPLIER;
  }

  if(
    enemy.boss &&
    !enemy.weakBroken &&
    runRandom()<
      .18
  ){

    damage *=
      BOSS_WEAKPOINT_DAMAGE_MULTIPLIER;

    enemy.weakHp -=
      damage;

    textColor=
      "#ffe66b";

    if(
      enemy.textCooldown<=
      0
    ){

      addFloatingText(
        enemy.x,
        enemy.y,
        "WEAK!",
        "#ffe66b",
        15
      );

      enemy.textCooldown=
        .12;

    }

    if(
      enemy.weakHp<=
      0
    ){

      enemy.weakBroken=
        true;

      enemy.speed *=
        .82;

      enemy.damage *=
        .82;

      showMessage(
        "부위 파괴",
        "보스 능력 약화"
      );

    }

  }else if(
    !enemy.boss &&
    runRandom()<
      (
        bullet.weaponId===
        "sniper"
          ?
          .32
          :
          .13
      )
  ){

    damage *=
      1.8;

    textColor=
      "#ffd166";

    if(owner){

      owner.headshots++;

    }

  }

  if(
    bullet.colorType===
    "burn"
  ){

    const wasBurning=enemy.burn>0;

    enemy.burn=
      Math.max(
        enemy.burn,
        3.5
      );

    if(!wasBurning){
      createBurnBurst(enemy);
    }

  }

  if(
    bullet.colorType===
    "poison"
  ){

    enemy.poison=
      Math.max(
        enemy.poison,
        5
      );

  }

  if(
    bullet.colorType===
    "slow"
  ){

    enemy.slow=
      Math.max(
        enemy.slow,
        4
      );

  }

  if(
    bullet.colorType===
      "leech" &&
    owner
  ){

    owner.hp=
      Math.min(
        owner.maxHp,
        owner.hp+
        damage*
        .02
      );

  }

  if(owner){

    owner.hits++;

  }

  damageEnemy(
    enemy,
    damage,
    owner,
    {
      color:
        textColor
    }
  );

  createHitEffect(
    enemy.x,
    enemy.y,
    bullet.color || textColor || "#fff",
    textColor==="#ffe66b" || textColor==="#ffd166"
  );

  if(textColor==="#ffe66b" || textColor==="#ffd166"){
    playSfx("crit");
  }else{
    playSfx("hit");
  }

  if(
    bullet.chain>0
  ){
    let chained=0;
    for(const other of enemies){
      if(
        chained>=bullet.chain ||
        !other ||
        other.dead ||
        other.id===enemy.id ||
        Math.hypot(other.x-enemy.x,other.y-enemy.y)>190
      ){
        continue;
      }
      const chainDamage=
        damage*
        .34*
        (
          other.boss
            ?
            .62
            :
            1
        );

      damageEnemy(
        other,
        chainDamage,
        owner,
        {silentText:true,color:"#7ee9ff"}
      );
      chained++;
    }
  }

  /*
    직접 맞은 enemy.id를 제외한다.
    보스에게 직접 피해 + 폭발 피해가 중복되지 않는다.
  */

  if(
    bullet.blast>
      0 ||
    (
      bullet.colorType===
        "blast" &&
      bullet.weaponId!==
        "rainbow"
    )
  ){

    explosion(
      enemy.x,
      enemy.y,
      bullet.blast>
        0
        ?
        bullet.blast
        :
        70,
      damage*
      .22,
      owner,
      enemy.id
    );

  }

  /*
    분열탄.

    부모가 이미 맞힌 적 목록을 복사한다.
  */

  if(
    bullet.colorType===
      "split" &&
    !bullet.split
  ){

    for(
      const offset
      of [
        -.32,
        .32
      ]
    ){

      if(
        bullets.length>=
        MAX_BULLETS
      ){

        break;

      }

      const angle=
        Math.atan2(
          bullet.vy,
          bullet.vx
        )+
        offset;

      bullets.push({

        id:
          createId(),

        x:
          enemy.x,

        y:
          enemy.y,

        vx:
          Math.cos(
            angle
          )*
          620,

        vy:
          Math.sin(
            angle
          )*
          620,

        damage:
          bullet.damage*
          .42,

        radius:2,

        life:.7,

        ownerId:
          bullet.ownerId,

        weaponId:
          bullet.weaponId,

        colorType:
          "power",

        color:
          bullet.color,

        pierce:0,

        blast:0,

        split:true,

        hitIds:[
          ...(
            bullet.hitIds ||
            []
          )
        ],

        hitObjectiveIds:[]

      });

    }

  }

}

/* =========================================================
   v78 · 적 공간 분할

   총알 하나마다 모든 적을 검사하던 구조를
   근처 셀만 조회하도록 바꿔 후반 웨이브 CPU 부하를 줄인다.
========================================================= */

const ENEMY_SPATIAL_CELL_SIZE=
  180;

const enemySpatialGrid=
  new Map();

function enemySpatialKey(
  cellX,
  cellY
){
  return `${cellX},${cellY}`;
}

function rebuildEnemySpatialGrid(){

  enemySpatialGrid.clear();

  for(
    const enemy
    of enemies
  ){
    if(
      !enemy ||
      enemy.dead ||
      !Number.isFinite(
        enemy.x
      ) ||
      !Number.isFinite(
        enemy.y
      )
    ){
      continue;
    }

    const cellX=
      Math.floor(
        enemy.x/
        ENEMY_SPATIAL_CELL_SIZE
      );

    const cellY=
      Math.floor(
        enemy.y/
        ENEMY_SPATIAL_CELL_SIZE
      );

    const key=
      enemySpatialKey(
        cellX,
        cellY
      );

    let bucket=
      enemySpatialGrid.get(
        key
      );

    if(
      !bucket
    ){
      bucket=[];
      enemySpatialGrid.set(
        key,
        bucket
      );
    }

    bucket.push(
      enemy
    );
  }

}

function getNearbyEnemies(
  x,
  y,
  range
){

  const results=[];

  const minCellX=
    Math.floor(
      (
        x-
        range
      )/
      ENEMY_SPATIAL_CELL_SIZE
    );

  const maxCellX=
    Math.floor(
      (
        x+
        range
      )/
      ENEMY_SPATIAL_CELL_SIZE
    );

  const minCellY=
    Math.floor(
      (
        y-
        range
      )/
      ENEMY_SPATIAL_CELL_SIZE
    );

  const maxCellY=
    Math.floor(
      (
        y+
        range
      )/
      ENEMY_SPATIAL_CELL_SIZE
    );

  for(
    let cellX=
      minCellX;
    cellX<=
      maxCellX;
    cellX++
  ){
    for(
      let cellY=
        minCellY;
      cellY<=
        maxCellY;
      cellY++
    ){
      const bucket=
        enemySpatialGrid.get(
          enemySpatialKey(
            cellX,
            cellY
          )
        );

      if(
        bucket
      ){
        results.push(
          ...bucket
        );
      }
    }
  }

  return results;
}

/* =========================================================
   총알 업데이트

   보스 멈춤 방지 핵심
========================================================= */

function updateBullets(
  dt
){

  for(
    let i=
      bullets.length-
      1;
    i>=0;
    i--
  ){

    const bullet=
      bullets[i];

    if(
      !bullet ||
      !Number.isFinite(
        bullet.x
      ) ||
      !Number.isFinite(
        bullet.y
      )
    ){

      bullets.splice(
        i,
        1
      );

      continue;

    }

    bullet.life -=
      dt;

    if(
      bullet.life<=
      0
    ){

      bullets.splice(
        i,
        1
      );

      continue;

    }

    if(
      !Array.isArray(
        bullet.hitIds
      )
    ){

      bullet.hitIds=[];

    }

    if(
      !Array.isArray(
        bullet.hitObjectiveIds
      )
    ){

      bullet.hitObjectiveIds=[];

    }

    if(
      bullet.colorType===
      "homing"
    ){

      let target=
        null;

      let best=
        240;

      const nearbyEnemies=
        getNearbyEnemies(
          bullet.x,
          bullet.y,
          260
        );

      for(
        const enemy
        of nearbyEnemies
      ){

        if(
          enemy.dead ||
          bullet.hitIds.includes(
            enemy.id
          )
        ){

          continue;

        }

        const d=
          Math.hypot(
            enemy.x-
            bullet.x,
            enemy.y-
            bullet.y
          );

        if(
          d<
          best
        ){

          best=
            d;

          target=
            enemy;

        }

      }

      if(target){

        const speed=
          Math.hypot(
            bullet.vx,
            bullet.vy
          );

        const angle=
          Math.atan2(
            target.y-
            bullet.y,
            target.x-
            bullet.x
          );

        bullet.vx=
          lerp(
            bullet.vx,
            Math.cos(
              angle
            )*
            speed,
            .08
          );

        bullet.vy=
          lerp(
            bullet.vy,
            Math.sin(
              angle
            )*
            speed,
            .08
          );

      }

    }

    bullet.x +=
      bullet.vx*
      dt;

    bullet.y +=
      bullet.vy*
      dt;

    /*
      둥지 충돌
    */

    for(
      const objective
      of objectives
    ){

      if(
        objective.type!==
          "nest" ||
        objective.dead ||
        bullet.hitObjectiveIds.includes(
          objective.id
        )
      ){

        continue;

      }

      if(
        Math.hypot(
          objective.x-
          bullet.x,
          objective.y-
          bullet.y
        )>=
        objective.radius+
        bullet.radius
      ){

        continue;

      }

      bullet.hitObjectiveIds.push(
        objective.id
      );

      objective.hp -=
        bullet.damage;

      bullet.pierce--;

      if(
        objective.hp<=
          0 &&
        !objective.dead
      ){

        objective.dead=
          true;

        mission.progress++;

        score +=
          getDifficultyAdjustedScore(
            500
          );

        createExplosionVisual(
          objective.x,
          objective.y,
          75
        );

      }

      if(
        bullet.pierce<
        0
      ){

        bullet.life=
          0;

      }

      break;

    }

    if(
      bullet.life<=
      0
    ){

      bullets.splice(
        i,
        1
      );

      continue;

    }

    /*
      적 충돌.

      이미 맞힌 enemy.id가 있으면
      보스 몸속에 총알이 남아 있어도 다시 맞지 않는다.
    */

    const collisionCandidates=
      getNearbyEnemies(
        bullet.x,
        bullet.y,
        96
      );

    for(
      const enemy
      of collisionCandidates
    ){

      if(
        !enemy ||
        enemy.dead ||
        bullet.hitIds.includes(
          enemy.id
        )
      ){

        continue;

      }

      const hit=
        Math.hypot(
          enemy.x-
          bullet.x,
          enemy.y-
          bullet.y
        )<
        enemy.radius+
        bullet.radius;

      if(
        !hit
      ){

        continue;

      }

      /*
        hitEnemy보다 먼저 기록.
      */

      bullet.hitIds.push(
        enemy.id
      );

      const owner=
        players.get(
          bullet.ownerId
        ) ||
        player;

      hitEnemy(
        enemy,
        bullet,
        owner
      );

      bullet.pierce--;

      if(
        bullet.pierce<
        0
      ){

        bullet.life=
          0;

      }

      /*
        한 프레임에는 한 대상 충돌만 처리.
      */

      break;

    }

    if(
      bullet.life<=
      0
    ){

      bullets.splice(
        i,
        1
      );

    }

  }

  /*
    적 탄환
  */

  for(
    let i=
      enemyBullets.length-
      1;
    i>=0;
    i--
  ){

    const bullet=
      enemyBullets[i];

    if(
      !bullet ||
      !Number.isFinite(
        bullet.x
      ) ||
      !Number.isFinite(
        bullet.y
      )
    ){

      enemyBullets.splice(
        i,
        1
      );

      continue;

    }

    bullet.life -=
      dt;

    bullet.x +=
      bullet.vx*
      dt;

    bullet.y +=
      bullet.vy*
      dt;

    for(
      const member
      of players.values()
    ){

      if(
        member.dead ||
        member.downed
      ){

        continue;

      }

      if(
        Math.hypot(
          member.x-
          bullet.x,
          member.y-
          bullet.y
        )>=
        member.radius+
        bullet.radius
      ){

        continue;

      }

      damagePlayer(
        member,
        bullet.damage
      );

      bullet.life=
        0;

      break;

    }

    if(
      bullet.life<=
      0
    ){

      enemyBullets.splice(
        i,
        1
      );

    }

  }

  const activeBulletCap=
    getActiveBulletCap();

  if(
    bullets.length>
    activeBulletCap
  ){

    bullets.splice(
      0,
      bullets.length-
      activeBulletCap
    );

  }

  const activeEnemyBulletCap=
    getActiveEnemyBulletCap();

  if(
    enemyBullets.length>
    activeEnemyBulletCap
  ){

    enemyBullets.splice(
      0,
      enemyBullets.length-
      activeEnemyBulletCap
    );

  }

}

/* =========================================================
   적 생성
========================================================= */

function chooseEnemyType(){

  const list=[
    "walker"
  ];

  if(
    wave>=
    3
  ){

    list.push(
      "runner"
    );

  }

  if(
    wave>=
    5
  ){

    list.push(
      "tank"
    );

  }

  if(
    wave>=
    7
  ){

    list.push(
      "spitter"
    );

  }

  if(
    wave>=
    10
  ){

    list.push(
      "charger"
    );

  }

  if(
    wave>=
    14
  ){

    list.push(
      "bomber"
    );

  }

  return list[
    Math.floor(
      runRandom()*
      list.length
    )
  ];

}

function spawnPosition(){

  const angle=
    runRandom()*
    Math.PI*
    2;

  const range=
    580+
    runRandom()*
    300;

  return{

    x:
      player.x+
      Math.cos(
        angle
      )*
      range,

    y:
      player.y+
      Math.sin(
        angle
      )*
      range

  };

}

function spawnEnemy(){

  if(
    !player ||
    enemies.length>=
    MAX_ENEMIES
  ){

    return;

  }

  const type=
    chooseEnemyType();

  const base=
    ENEMY_TYPES[type];

  const position=
    spawnPosition();

  const scale=
    1+
    wave*
    .068+
    Math.max(
      0,
      wave-
      35
    )*
    .028+
    Math.pow(Math.max(0,wave-20),1.18)*.0038;

  const enemy={

    id:
      createId(),

    type,

    name:
      base.name,

    x:
      position.x,

    y:
      position.y,

    angle:0,

    radius:
      base.radius,

    maxHp:
      base.hp*
      scale,

    hp:
      base.hp*
      scale,

    speed:
      base.speed*
      (
        1+
        Math.min(
          .66,
          wave*
          .0053
        )
      ),

    damage:
      base.damage*
      (
        1+
        wave*
        .025+
        Math.max(0,wave-40)*.004
      ),

    color:
      base.color,

    elite:
      eliteWave &&
      runRandom()<
      .3,

    boss:false,

    dead:false,

    burn:0,

    poison:0,

    slow:0,

    contactTimer:0,

    shootTimer:1,

    skillTimer:2,

    gait:
      runRandom()*
      10,

    hitFlash:0,

    textCooldown:0

  };

  if(
    enemy.elite
  ){

    enemy.maxHp *=
      1.55;

    enemy.hp=
      enemy.maxHp;

    enemy.speed *=
      1.04;

    enemy.damage *=
      1.20;

  }

  enemies.push(
    enemy
  );

}

/* =========================================================
   보스
========================================================= */

function spawnBoss(){

  if(
    !player ||
    enemies.length>=
    MAX_ENEMIES
  ){

    return;

  }

  /*
    웨이브 1~9 추가 보스도
    음수 인덱스가 발생하지 않는다.
  */

  const bossIndex=
    Math.max(
      0,
      Math.floor(
        (
          wave-
          1
        )/
        10
      )
    ) %
    BOSSES.length;

  const definition=
    BOSSES[
      bossIndex
    ];

  const position=
    spawnPosition();

  const hp=
    (
      1250+
      wave*
      165
    )*
    (
      1+
      Math.max(
        0,
        wave-
        45
      )*
      .032
    );

  const boss = {

  id:createId(),

  type:"boss",
  boss:true,

  bossIndex,

  name:
    definition[0],

  color:
    definition[1],

  x:
    position.x,

  y:
    position.y,

  radius:52,

  hp,
  maxHp:hp,

  speed:
    33 +
    wave * .16,

  damage:
    10 +
    wave * .19 + Math.max(0,wave-50)*.035,

  elite:true,

  dead:false,

  burn:0,
  poison:0,
  slow:0,

  contactTimer:0,

  /*
    첫 탄막: 약 1초
    두 번째 탄막: 약 2.75초
  */
  shootTimer:1,

  /*
    기존 오류 시점이었던 특수기.
    새 updateBoss에서는 안전하게 처리된다.
  */
  skillTimer:3,

  phase:1,

  weakHp:
    hp * .22,

  weakBroken:false,

  gait:0,

  hitFlash:0,

  textCooldown:0

  };

  enemies.push(
    boss
  );

  currentBoss =
    boss;

  playSfx("bossSpawn");

  addParticle({
    type:"shockwave",
    x:boss.x,
    y:boss.y,
    radius:150,
    color:"#d96cff",
    width:10,
    life:.75,
    maxLife:.75
  });

}

/* =========================================================
   타겟
========================================================= */

function nearestTarget(
  source
){

  let target=
    null;

  let best=
    Infinity;

  for(
    const enemy
    of enemies
  ){

    if(
      enemy.dead
    ){

      continue;

    }

    const d=
      distance(
        source,
        enemy
      );

    if(
      d<
      best
    ){

      best=
        d;

      target=
        enemy;

    }

  }

  return target;

}

function nearestPlayer(
  enemy
){

  let target=
    null;

  let best=
    Infinity;

  for(
    const member
    of players.values()
  ){

    if(
      member.dead ||
      member.downed
    ){

      continue;

    }

    const d=
      distance(
        enemy,
        member
      );

    if(
      d<
      best
    ){

      best=
        d;

      target=
        member;

    }

  }

  return target;

}

/* =========================================================
   적 탄환
========================================================= */

function fireEnemyBullet(
  enemy,
  target,
  speed,
  damage
){

  if(
    enemyBullets.length>=
    MAX_ENEMY_BULLETS
  ){

    return;

  }

  const angle=
    Math.atan2(
      target.y-
      enemy.y,
      target.x-
      enemy.x
    );

  enemyBullets.push({

    x:
      enemy.x,

    y:
      enemy.y,

    vx:
      Math.cos(
        angle
      )*
      speed,

    vy:
      Math.sin(
        angle
      )*
      speed,

    damage,

    radius:5,

    life:4

  });

}

/* =========================================================
   적 AI
========================================================= */

function updateBoss(
  boss,
  target,
  dt,
  nx,
  ny,
  range
){

  if(
    !boss ||
    boss.dead ||
    !target ||
    target.dead
  ){
    return;
  }

  /*
    잘못된 타이머 값 방어
  */
  if(
    !Number.isFinite(
      boss.shootTimer
    )
  ){
    boss.shootTimer = 1;
  }

  if(
    !Number.isFinite(
      boss.skillTimer
    )
  ){
    boss.skillTimer = 3;
  }

  /*
    2페이즈
  */
  if(
    boss.hp <
    boss.maxHp * .5
  ){
    boss.phase = 2;
  }

  const speedMultiplier =
    boss.phase === 2
      ?
      1.22
      :
      1;

  /*
    이동
  */
  if(
    range > 100
  ){

    boss.x +=
      nx *
      boss.speed *
      speedMultiplier *
      dt;

    boss.y +=
      ny *
      boss.speed *
      speedMultiplier *
      dt;

  }

  /*
    일반 탄막
  */
  if(
    boss.shootTimer <= 0
  ){

    const count =
      boss.phase === 2
        ?
        7
        :
        5;

    const available =
      Math.max(
        0,
        180 -
        enemyBullets.length
      );

    const fireCount =
      Math.min(
        count,
        available
      );

    for(
      let i = 0;
      i < fireCount;
      i++
    ){

      const angle =
        boss.angle +
        (
          i -
          (
            fireCount -
            1
          ) / 2
        ) *
        .16;

      enemyBullets.push({

        x:
          boss.x,

        y:
          boss.y,

        vx:
          Math.cos(
            angle
          ) *
          260,

        vy:
          Math.sin(
            angle
          ) *
          260,

        damage:
          boss.damage *
          .72,

        radius:6,

        life:4

      });

    }

    playSfx("bossShot");

    boss.shootTimer =
      boss.phase === 2
        ?
        1.2
        :
        1.75;

  }

  /*
    특수 공격

    기존 shockwave 파티클 생성 코드를
    완전히 제거한다.

    단순 범위 공격만 실행하므로
    파티클 처리 오류가 발생할 수 없다.
  */
  if(
    boss.skillTimer <= 0
  ){

    const skillRadius =
      boss.phase === 2
        ?
        240
        :
        190;

    if(
      range <
      skillRadius
    ){

      damagePlayer(
        target,
        boss.damage *
        .7
      );

    }

    /*
      화면 흔들림만 사용.
    */
    camera.shake =
      Math.max(
        camera.shake,
        10
      );

    addParticle({
      type:"shockwave",
      x:boss.x,
      y:boss.y,
      radius:skillRadius,
      color:boss.phase===2?"#ff536f":"#c277ff",
      width:12,
      life:.65,
      maxLife:.65
    });

    playSfx("bossSkill");

    boss.skillTimer =
      boss.phase === 2
        ?
        3.2
        :
        4.5;

  }

  /*
    접촉 피해
  */
  if(
    range <
      boss.radius +
      target.radius &&
    boss.contactTimer <= 0
  ){

    damagePlayer(
      target,
      boss.damage *
      .76
    );

    boss.contactTimer =
      .9;

  }

}

function updateEnemy(
  enemy,
  dt
){

  if(
    !enemy ||
    enemy.dead
  ){

    return;

  }

  enemy.contactTimer -= dt;
enemy.shootTimer -= dt;
enemy.skillTimer -= dt;

  enemy.hitFlash -=
    dt;

  enemy.textCooldown -=
    dt;

  enemy.gait +=
    dt*
    enemy.speed*
    .08;

  if(
    enemy.burn>
    0
  ){

    enemy.burn -=
      dt;

    damageEnemy(
      enemy,
      8*
      dt,
      player,
      {
        silentText:true
      }
    );

    const burnMode=GRAPHICS_MODES[graphicsMode] || GRAPHICS_MODES.normal;
    if(
      burnMode.detail>0 &&
      Math.random()<dt*(burnMode.detail>=3?16:8)
    ){
      addParticle({
        type:"flame",
        x:enemy.x+random(-enemy.radius*.55,enemy.radius*.55),
        y:enemy.y+random(-enemy.radius*.25,enemy.radius*.35),
        vx:random(-18,18),
        vy:random(-72,-30),
        size:random(3.5,8),
        color:Math.random()<.55?"#ff582b":"#ffc83d",
        life:random(.22,.5),
        maxLife:.5
      });
    }

  }

  if(
    enemy.dead
  ){

    return;

  }

  if(
    enemy.poison>
    0
  ){

    enemy.poison -=
      dt;

    damageEnemy(
      enemy,
      5*
      dt,
      player,
      {
        silentText:true
      }
    );

  }

  if(
    enemy.dead
  ){

    return;

  }

  if(
    enemy.slow>
    0
  ){

    enemy.slow -=
      dt;

  }

  const target=
    nearestPlayer(
      enemy
    );

  if(
    !target
  ){

    return;

  }

  const dx=
    target.x-
    enemy.x;

  const dy=
    target.y-
    enemy.y;

  const range=
    Math.hypot(
      dx,
      dy
    ) ||
    1;

  const nx=
    dx/
    range;

  const ny=
    dy/
    range;

  enemy.angle=
    Math.atan2(
      dy,
      dx
    );

  const speed=
    enemy.speed*
    (
      enemy.slow>
      0
        ?
        .48
        :
        1
    );

  if(
    enemy.boss
  ){

    updateBoss(
      enemy,
      target,
      dt,
      nx,
      ny,
      range
    );

    return;

  }

  if(
    enemy.type===
    "spitter"
  ){

    if(
      range>
      240
    ){

      enemy.x +=
        nx*
        speed*
        dt;

      enemy.y +=
        ny*
        speed*
        dt;

    }

    if(
      enemy.shootTimer<=
      0
    ){

      fireEnemyBullet(
        enemy,
        target,
        260,
        enemy.damage*
        .8
      );

      enemy.shootTimer=
        1.7;

    }

  }else{

    enemy.x +=
      nx*
      speed*
      dt;

    enemy.y +=
      ny*
      speed*
      dt;

  }

  if(
    range<
      enemy.radius+
      target.radius+
      5 &&
    enemy.contactTimer<=
      0
  ){

    damagePlayer(
      target,
      enemy.damage
    );

    enemy.contactTimer=
      .9;

  }

}

/* =========================================================
   레벨업
========================================================= */

const LEVEL_UPGRADES=[

  {
    name:"강화 탄약",
    desc:"공격력 +15%",
    apply(target){
      target.buffs.damage +=
        .15;
    }
  },

  {
    name:"신경 가속",
    desc:"공격 속도 +12%",
    apply(target){
      target.buffs.rate +=
        .12;
    }
  },

  {
    name:"경량 장비",
    desc:"이동속도 +10%",
    apply(target){
      target.speed *=
        1.1;
    }
  },

  {
    name:"생존 본능",
    desc:"최대 체력 +18",
    apply(target){

      target.maxHp +=
        18;

      target.hp +=
        18;

    }
  },

  {
    name:"관통탄",
    desc:"관통 +1",
    apply(target){
      target.buffs.pierce++;
    }
  },

  {
    name:"치명 훈련",
    desc:"치명타 확률 +8%",
    apply(target){
      target.buffs.crit +=
        .08;
    }
  }

];


function updatePausedFromMultiplayerLocks(){

  const multiplayerPause=
    multiplayer.active &&
    (
      multiplayer.adminPaused ||
      multiplayer.levelUpPaused
    );

  const localOverlayPause=
    ui.pauseMenu?.style.display===
      "flex" ||
    ui.adminPanel?.style.display===
      "flex" ||
    ui.adminLogin?.style.display===
      "flex" ||
    ui.levelUp?.style.display===
      "flex";

  if(
    state==="playing"
  ){
    paused=
      Boolean(
        multiplayerPause ||
        localOverlayPause
      );
  }

}

function broadcastLevelUpPauseState(){

  if(
    !multiplayer.active ||
    !multiplayer.isHost
  ){
    return;
  }

  multiplayer.levelUpPaused=
    multiplayer.levelUpPauseOwners.size>
    0;

  sendRoomEvent(
    "levelup_pause",
    {
      owners:
        [
          ...multiplayer.levelUpPauseOwners
        ],
      paused:
        multiplayer.levelUpPaused
    },
    {
      silent:true
    }
  );

  updatePausedFromMultiplayerLocks();

}

function setMultiplayerLevelUpPauseOwner(
  playerId,
  enabled
){

  const id=
    String(
      playerId ||
      ""
    );

  if(
    !id
  ){
    return;
  }

  if(
    !multiplayer.active
  ){
    multiplayer.levelUpPaused=
      Boolean(
        enabled
      );

    updatePausedFromMultiplayerLocks();
    return;
  }

  if(
    enabled
  ){
    paused=
      true;
  }

  if(
    multiplayer.isHost
  ){
    if(
      enabled
    ){
      multiplayer.levelUpPauseOwners.add(
        id
      );
    }else{
      multiplayer.levelUpPauseOwners.delete(
        id
      );
    }

    broadcastLevelUpPauseState();
    return;
  }

  sendRoomEvent(
    "levelup_pause_request",
    {
      playerId:
        id,
      paused:
        Boolean(
          enabled
        )
    },
    {
      silent:true
    }
  );

}

function finishLocalLevelUpPause(){

  const localId=
    player?.id ||
    save.playerId;

  if(
    multiplayer.active
  ){
    setMultiplayerLevelUpPauseOwner(
      localId,
      false
    );
  }else{
    multiplayer.levelUpPaused=
      false;

    updatePausedFromMultiplayerLocks();
  }

}

function openLevelUp(){

  if(
    !player ||
    pendingLevelUps<=
      0 ||
    ui.levelUp.style.display===
      "flex"
  ){

    return;

  }

  paused=
    true;

  setMultiplayerLevelUpPauseOwner(
    player.id,
    true
  );

  ui.levelChoices.innerHTML=
    "";

  const indexes=[];

  while(
    indexes.length<
    3
  ){

    const index=
      Math.floor(
        runRandom()*
        LEVEL_UPGRADES.length
      );

    if(
      !indexes.includes(
        index
      )
    ){

      indexes.push(
        index
      );

    }

  }

  for(
    const index
    of indexes
  ){

    const upgrade=
      LEVEL_UPGRADES[index];

    const button=
      document.createElement(
        "button"
      );

    button.className=
      "choice";

    const title=
      document.createElement(
        "h3"
      );

    title.textContent=
      upgrade.name;

    const description=
      document.createElement(
        "p"
      );

    description.textContent=
      upgrade.desc;

    button.append(
      title,
      description
    );

    button.addEventListener(
      "click",
      () => {

        upgrade.apply(
          player
        );

        if(
          multiplayer.active &&
          !multiplayer.isHost
        ){
          sendCriticalRoomEvent(
            "level_up_choice",
            {
              playerId:
                player.id,
              upgradeIndex:
                index
            }
          );
        }

        playSfx("levelUp");

        pendingLevelUps--;

        hideOverlay(
          ui.levelUp
        );

        if(
          pendingLevelUps>
          0
        ){

          paused=
            true;

          setTimeout(
            openLevelUp,
            50
          );

        }else{

          finishLocalLevelUpPause();

        }

      }
    );

    ui.levelChoices.append(
      button
    );

  }

  showOverlay(
    ui.levelUp
  );

}

/* =========================================================
   플레이어 업데이트
========================================================= */

function getPlayerControl(
  owner
){

  if(
    !owner.local
  ){

    const remote=multiplayer.remoteInputs.get(owner.id);
    const age=getRemoteInputAge(remote);

    if(remote && age<1400){
      return remote;
    }

    return{
      x:0,
      y:0,
      aimX:owner.angle!=null?Math.cos(owner.angle):1,
      aimY:owner.angle!=null?Math.sin(owner.angle):0,
      firing:false,
      auto:false
    };

  }

  let x=
    input.moveX;

  let y=
    input.moveY;

  if(
    !IS_MOBILE
  ){

    x=
      (
        input.keys.has(
          "KeyD"
        ) ||
        input.keys.has(
          "ArrowRight"
        )
          ?
          1
          :
          0
      )-
      (
        input.keys.has(
          "KeyA"
        ) ||
        input.keys.has(
          "ArrowLeft"
        )
          ?
          1
          :
          0
      );

    y=
      (
        input.keys.has(
          "KeyS"
        ) ||
        input.keys.has(
          "ArrowDown"
        )
          ?
          1
          :
          0
      )-
      (
        input.keys.has(
          "KeyW"
        ) ||
        input.keys.has(
          "ArrowUp"
        )
          ?
          1
          :
          0
      );

  }

  return{
    x,
    y,
    aimX:input.aimX,
    aimY:input.aimY,
    firing:input.firing
  };

}

function markRemoteInputReceived(payload){
  if(!payload||typeof payload!=="object")return null;
  payload._lwReceivedAt=performance.now();
  return payload;
}

function getRemoteInputAge(payload){
  const receivedAt=Number(payload?._lwReceivedAt);
  if(!Number.isFinite(receivedAt))return Infinity;
  return Math.max(0,performance.now()-receivedAt);
}

function acceptRemoteInputPacket(payload){
  if(!multiplayer.isHost)return false;
  if(!payload?.playerId||payload.playerId===save.playerId)return false;
  if(payload?.__lw?.sender&&payload.__lw.sender!==payload.playerId)return false;

  const seq=Number(payload?.__lw?.seq)||0;
  const senderSession=payload?.__lw?.sessionId||"legacy";
  const sequenceKey=`${payload.playerId}:${senderSession}`;
  const previous=multiplayer.lastInputSeq.get(sequenceKey)||0;
  if(seq&&seq<=previous)return false;
  if(seq)multiplayer.lastInputSeq.set(sequenceKey,seq);

  updateMultiplayerLatency(payload);
  multiplayer.remoteInputs.set(
    payload.playerId,
    markRemoteInputReceived(payload)
  );
  return true;
}

function updatePlayer(
  owner,
  dt
){

  if(
    !owner ||
    owner.dead
  ){

    return;

  }

  owner.fireTimer -=
    dt;

  owner.meleeCooldown -=
    dt;

  owner.meleeFlash -=
    dt;

  owner.muzzleTimer -=
    dt;

  owner.dashCooldown -=
    dt;

  owner.invincible -=
    dt;

  owner.comboTimer -=
    dt;

  if(
    owner.comboTimer<=
    0
  ){

    owner.combo=
      0;

  }

  if(
    owner.regen>
      0 &&
    !owner.downed
  ){

    owner.hp=
      Math.min(
        owner.maxHp,
        owner.hp+
        owner.regen*
        dt
      );

  }

  const control=
    getPlayerControl(
      owner
    );

  let mx=
    Number(
      control.x
    ) ||
    0;

  let my=
    Number(
      control.y
    ) ||
    0;

  const movementLength=
    Math.hypot(
      mx,
      my
    );

  if(
    movementLength>
    1
  ){

    mx /=
      movementLength;

    my /=
      movementLength;

  }

  owner.motion=
    lerp(
      owner.motion,
      clamp(
        movementLength,
        0,
        1
      ),
      .2
    );

  owner.x +=
    mx*
    owner.speed*
    dt;

  owner.y +=
    my*
    owner.speed*
    dt;

  let aimX=
    Number(
      control.aimX
    ) ||
    1;

  let aimY=
    Number(
      control.aimY
    ) ||
    0;

  let firing=
    Boolean(
      control.firing
    );

  /*
    v107: 이전 버전 클라이언트가 auto:true를 보내더라도
    방장 시뮬레이션에서는 절대 자동 조준/발사로 처리하지 않는다.
  */
  const ownerAutoMode=
    false;

  if(
    ownerAutoMode
  ){

    const target=
      nearestTarget(
        owner
      );

    if(target){

      const dx=
        target.x-
        owner.x;

      const dy=
        target.y-
        owner.y;

      const length=
        Math.hypot(
          dx,
          dy
        ) ||
        1;

      aimX=
        dx/
        length;

      aimY=
        dy/
        length;

      firing=
        true;

    }

  }

  owner.angle=
    Math.atan2(
      aimY,
      aimX
    );

  if(firing){

    fireWeapon(
      owner,
      aimX,
      aimY
    );

  }

  updatePet(
    owner,
    dt
  );

}


/* =========================================================
   펫 / 근접 무기
========================================================= */

function useMelee(){
  if(!player || player.dead || player.downed || player.meleeCooldown>0 || state!=="playing"){
    return;
  }

  const melee=
    MELEE_WEAPONS[player.meleeWeapon] ||
    MELEE_WEAPONS.knife;

  player.meleeCooldown=
    melee.cooldown;

  player.meleeFlash=.15;

  createMeleeEffect(player,melee);
  playSfx("melee");

  const facing=
    player.angle;

  let hitCount=0;

  for(const enemy of enemies){
    if(enemy.dead) continue;

    const dx=enemy.x-player.x;
    const dy=enemy.y-player.y;
    const d=Math.hypot(dx,dy);

    if(d>melee.range+enemy.radius) continue;

    const angle=Math.atan2(dy,dx);
    let diff=Math.atan2(Math.sin(angle-facing),Math.cos(angle-facing));

    if(Math.abs(diff)>melee.arc/2) continue;

    damageEnemy(
      enemy,
      melee.damage*player.damageMult*(1+player.buffs.damage),
      player,
      {color:"#ffd091",size:14}
    );

    const impactColor=
      player.meleeWeapon==="lightsaber"
        ? getMeleeVisualColor(player)
        : player.meleeWeapon==="shockBaton"
          ? "#76ecff"
          : player.meleeWeapon==="axe"
            ? "#ff7854"
            : player.meleeWeapon==="katana"
              ? "#dff8ff"
              : player.meleeWeapon==="machete"
                ? "#ffd38a"
                : player.meleeWeapon==="wornSword"
                  ? "#b9a88d"
                  : "#eefaff";

    createHitEffect(
      enemy.x,
      enemy.y,
      impactColor,
      player.meleeWeapon==="axe"
    );

    if(melee.slow){
      enemy.slow=Math.max(enemy.slow,melee.slow);
    }

    hitCount++;
    const meleeHitLimit=
      player.meleeWeapon==="lightsaber" ? 18 :
      player.meleeWeapon==="katana" ? 14 :
      10;
    if(hitCount>=meleeHitLimit) break;
  }

  if(hitCount>0){
    playSfx("meleeHit");
  }

  camera.shake=Math.max(camera.shake,hitCount>0?7:4);
}

function updateSinglePet(owner,dt){
  if(!owner || owner.dead || !owner.petId) return;

  const pet=PETS[owner.petId] || PETS.drone;

  owner.petFireTimer-=dt;
  owner.petHealTimer-=dt;
  owner.petAngle+=dt*(1.4+owner.motion*.8);

  const desiredX=owner.x+Math.cos(owner.petAngle)*44;
  const desiredY=owner.y+Math.sin(owner.petAngle)*32;

  if(!Number.isFinite(owner.petX) || owner.petX===0){
    owner.petX=desiredX;
    owner.petY=desiredY;
  }

  owner.petX=lerp(owner.petX,desiredX,.12);
  owner.petY=lerp(owner.petY,desiredY,.12);

  if(pet.heal && owner.petHealTimer<=0){
    owner.hp=Math.min(owner.maxHp,owner.hp+pet.heal);
    owner.petHealTimer=1/Math.max(.1,pet.rate);
    playSfx("heal");
    if(owner.textCooldown<=0){
      addFloatingText(owner.x,owner.y-10,`+${pet.heal}`,"#64eb99",11);
    }
  }

  if(pet.shield && enemyBullets.length && runRandom()<dt*.9){
    let bestIndex=-1;
    let best=90;
    for(let i=0;i<enemyBullets.length;i++){
      const b=enemyBullets[i];
      const d=Math.hypot(b.x-owner.petX,b.y-owner.petY);
      if(d<best){best=d;bestIndex=i;}
    }
    if(bestIndex>=0){
      enemyBullets.splice(bestIndex,1);
      createExplosionVisual(owner.petX,owner.petY,24);
    }
  }

  if(!pet.damage || owner.petFireTimer>0 || bullets.length>=MAX_BULLETS){
    return;
  }

  let target=null;
  let best=pet.range || 300;
  for(const enemy of enemies){
    if(enemy.dead) continue;
    const d=Math.hypot(enemy.x-owner.petX,enemy.y-owner.petY);
    if(d<best){best=d;target=enemy;}
  }

  if(!target) return;

  const angle=Math.atan2(target.y-owner.petY,target.x-owner.petX);
  const shotCount=Math.max(1,Math.floor(pet.pellets||1));
  const spread=shotCount>1?.16:.03;

  for(let i=0;i<shotCount&&bullets.length<MAX_BULLETS;i++){
    const shotAngle=angle+(i-(shotCount-1)/2)*spread;
    bullets.push({
      id:createId(),
      x:owner.petX,
      y:owner.petY,
      vx:Math.cos(shotAngle)*900,
      vy:Math.sin(shotAngle)*900,
      damage:pet.damage*(1+owner.level*.025),
      radius:pet.blast?4:3,
      life:1.45,
      ownerId:owner.id,
      weaponId:"pet",
      colorType:pet.colorType || "power",
      color:pet.color,
      pierce:pet.pierce || 0,
      blast:pet.blast || 0,
      chain:pet.chain || 0,
      instantKill:false,
      split:(pet.colorType==="split"),
      hitIds:[],
      hitObjectiveIds:[]
    });
  }

  owner.petFireTimer=1/Math.max(.1,pet.rate);
}


function updatePet(
  owner,
  dt
){

  if(
    !owner ||
    owner.dead
  ){
    return;
  }

  const petIds=
    getOwnerEquippedPets(
      owner
    );

  if(
    !petIds.length
  ){
    owner.petId=
      null;

    return;
  }

  if(
    !owner.petStates ||
    typeof owner.petStates!==
      "object"
  ){
    owner.petStates=
      {};
  }

  const original={
    petId:
      owner.petId,

    petX:
      owner.petX,

    petY:
      owner.petY,

    petAngle:
      owner.petAngle,

    petFireTimer:
      owner.petFireTimer,

    petHealTimer:
      owner.petHealTimer
  };

  for(
    let index=0;
    index<
    petIds.length;
    index++
  ){
    const petId=
      petIds[
        index
      ];

    let state=
      owner.petStates[
        petId
      ];

    if(
      !state
    ){
      const angle=
        index*
        Math.PI*
        2/
        Math.max(
          1,
          petIds.length
        );

      state={
        x:
          owner.x+
          Math.cos(
            angle
          )*
          44,

        y:
          owner.y+
          Math.sin(
            angle
          )*
          32,

        angle,

        fireTimer:
          index*
          .08,

        healTimer:
          index*
          .12
      };

      owner.petStates[
        petId
      ]=
        state;
    }

    owner.petId=
      petId;

    owner.petX=
      state.x;

    owner.petY=
      state.y;

    owner.petAngle=
      state.angle;

    owner.petFireTimer=
      state.fireTimer;

    owner.petHealTimer=
      state.healTimer;

    updateSinglePet(
      owner,
      dt
    );

    state.x=
      owner.petX;

    state.y=
      owner.petY;

    state.angle=
      owner.petAngle;

    state.fireTimer=
      owner.petFireTimer;

    state.healTimer=
      owner.petHealTimer;
  }

  const primary=
    owner.petStates[
      petIds[0]
    ];

  owner.petIds=
    [
      ...petIds
    ];

  owner.petId=
    petIds[0] ||
    original.petId ||
    null;

  owner.petX=
    primary?.x ??
    original.petX;

  owner.petY=
    primary?.y ??
    original.petY;

  owner.petAngle=
    primary?.angle ??
    original.petAngle;

  owner.petFireTimer=
    primary?.fireTimer ??
    original.petFireTimer;

  owner.petHealTimer=
    primary?.healTimer ??
    original.petHealTimer;

}

function drawSinglePet(owner){
  if(!owner || owner.dead || !owner.petId) return;

  const pet=PETS[owner.petId] || PETS.drone;
  const p=project(owner.petX,owner.petY,18);
  const mode=GRAPHICS_MODES[graphicsMode] || GRAPHICS_MODES.normal;
  const t=performance.now()*.001;
  const bob=Math.sin(t*3.2+owner.id.length)*2.3;

  /*
    v70:
    raven의 날갯짓 값은 기본 렌더와 고급 디테일 렌더에서 모두 사용한다.
    분기 내부 const로 두면 뒤쪽 디테일 블록에서는 스코프 밖이 된다.
  */
  const ravenFlap=
    Math.sin(
      t*7
    )*
    6;

  ctx.save();
  ctx.translate(p.x,p.y+bob);

  if(mode.detail===0){
    ctx.fillStyle=pet.color;
    ctx.beginPath();
    ctx.arc(0,0,7,0,Math.PI*2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if(mode.shadows){
    ctx.fillStyle="rgba(0,0,0,.36)";
    ctx.beginPath();
    ctx.ellipse(0,17-bob,13,4.2,0,0,Math.PI*2);
    ctx.fill();
  }

  if(mode.glow){
    ctx.shadowBlur=mode.detail>=6?24:15;
    ctx.shadowColor=pet.color;
  }

  if(owner.petId==="drone"){
    const rotor=Math.sin(t*18)*2;

    // 양쪽 회전 날개
    ctx.strokeStyle="rgba(210,245,255,.72)";
    ctx.lineWidth=2;
    ctx.beginPath();
    ctx.moveTo(-9,-1);ctx.lineTo(-17,-5);
    ctx.moveTo(9,-1);ctx.lineTo(17,-5);
    ctx.stroke();

    ctx.fillStyle="#26363d";
    ctx.fillRect(-22+rotor,-7,12,3);
    ctx.fillRect(10-rotor,-7,12,3);

    // 중앙 장갑 몸체
    ctx.fillStyle="#1c313a";
    ctx.beginPath();
    ctx.ellipse(0,0,11,8,0,0,Math.PI*2);
    ctx.fill();
    ctx.strokeStyle=pet.color;
    ctx.lineWidth=2;
    ctx.stroke();

    // 전방 센서
    ctx.fillStyle=pet.color;
    ctx.beginPath();
    ctx.arc(0,1,4.3,0,Math.PI*2);
    ctx.fill();
    ctx.fillStyle="#effdff";
    ctx.beginPath();
    ctx.arc(-1.2,-.3,1.3,0,Math.PI*2);
    ctx.fill();

    if(mode.detail>=3){
      // 안테나와 하부 추진기
      ctx.strokeStyle="#8ca6af";
      ctx.lineWidth=1.3;
      ctx.beginPath();ctx.moveTo(0,-8);ctx.lineTo(3,-14);ctx.stroke();
      ctx.fillStyle=pet.color;
      ctx.beginPath();ctx.arc(3,-14,1.7,0,Math.PI*2);ctx.fill();

      ctx.fillStyle="rgba(100,220,255,.45)";
      ctx.beginPath();
      ctx.moveTo(-5,7);ctx.lineTo(-2,14+Math.sin(t*12)*3);ctx.lineTo(0,7);ctx.fill();
      ctx.beginPath();
      ctx.moveTo(5,7);ctx.lineTo(2,14+Math.cos(t*12)*3);ctx.lineTo(0,7);ctx.fill();
    }

  }else if(owner.petId==="hound"){
    const step=Math.sin(t*9)*3;
    const wag=Math.sin(t*8)*5;
    const cute=mode.detail>=4;

    ctx.strokeStyle=cute?"#6d5847":"#31373a";
    ctx.lineCap="round";
    ctx.lineWidth=cute?5:4;
    ctx.beginPath();
    ctx.moveTo(-7,5);ctx.lineTo(-10+step,14);
    ctx.moveTo(-2,5);ctx.lineTo(-4-step,14);
    ctx.moveTo(6,5);ctx.lineTo(5+step,14);
    ctx.moveTo(10,4);ctx.lineTo(12-step,13);
    ctx.stroke();

    ctx.fillStyle=cute?"#b98355":"#3b332c";
    ctx.beginPath();
    if(cute){ctx.ellipse(-2,0,14,9,0,0,Math.PI*2);ctx.fill();}
    else{ctx.fillRect(-12,-6,21,13);}

    ctx.strokeStyle=pet.color;
    ctx.lineWidth=1.8;
    if(cute) ctx.stroke(); else ctx.strokeRect(-12,-6,21,13);

    ctx.fillStyle=cute?"#c99361":"#49382b";
    if(cute){
      ctx.beginPath();ctx.arc(11,-7,9.5,0,Math.PI*2);ctx.fill();
      ctx.beginPath();ctx.moveTo(5,-12);ctx.lineTo(7,-21);ctx.lineTo(11,-14);ctx.closePath();ctx.fill();
      ctx.beginPath();ctx.moveTo(13,-14);ctx.lineTo(18,-21);ctx.lineTo(20,-11);ctx.closePath();ctx.fill();
      ctx.fillStyle="#efe2cf";ctx.beginPath();ctx.ellipse(17,-4,6,4.5,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle="#201913";ctx.beginPath();ctx.arc(8,-8,2.7,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(15,-9,2.7,0,Math.PI*2);ctx.fill();
      ctx.fillStyle="#fff";ctx.beginPath();ctx.arc(7.3,-9,1,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(14.3,-10,1,0,Math.PI*2);ctx.fill();
      ctx.fillStyle="#211b18";ctx.beginPath();ctx.arc(20,-4.5,2.1,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle=pet.color;ctx.lineWidth=2.5;ctx.beginPath();ctx.arc(6,1,8,.25,1.45);ctx.stroke();

      if(mode.detail>=7){
        const sheen=ctx.createLinearGradient(-14,-8,16,10);
        sheen.addColorStop(0,"rgba(255,255,255,.34)");sheen.addColorStop(.35,"rgba(255,255,255,.04)");sheen.addColorStop(1,"rgba(90,35,15,.18)");
        ctx.fillStyle=sheen;ctx.beginPath();ctx.ellipse(-3,-2,12,7,-.1,0,Math.PI*2);ctx.fill();
        ctx.strokeStyle="rgba(255,240,220,.35)";ctx.lineWidth=1;
        for(let i=0;i<5;i++){ctx.beginPath();ctx.moveTo(-10+i*4,-6+Math.sin(t*2+i)*.5);ctx.lineTo(-7+i*4,-8);ctx.stroke();}
      }
    }else{
      ctx.fillRect(7,-10,10,11);
      ctx.beginPath();ctx.moveTo(10,-10);ctx.lineTo(12,-16);ctx.lineTo(15,-10);ctx.fill();
      ctx.fillStyle="#ff5d54";ctx.fillRect(14,-7,3,2.5);
    }

    ctx.strokeStyle=cute?"#c99361":pet.color;
    ctx.lineWidth=cute?5:2.5;
    ctx.beginPath();ctx.moveTo(-12,-2);ctx.quadraticCurveTo(-20,-9+wag,-24,-2+wag*.8);ctx.stroke();

    if(cute&&mode.detail>=4){
      ctx.fillStyle="#5c4638";ctx.beginPath();ctx.arc(-10+step,14,2.4,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(12-step,13,2.4,0,Math.PI*2);ctx.fill();
      ctx.fillStyle="#2a3033";ctx.fillRect(-8,-4,7,5);ctx.strokeStyle="rgba(255,200,130,.7)";ctx.strokeRect(-8,-4,7,5);
    }

  }else if(owner.petId==="medicBot"){
    // 회전 의료 링
    ctx.save();
    ctx.rotate(t*.8);
    ctx.strokeStyle="rgba(98,236,160,.58)";
    ctx.lineWidth=2;
    ctx.beginPath();ctx.ellipse(0,0,15,6,0,0,Math.PI*2);ctx.stroke();
    ctx.restore();

    // 캡슐 몸체
    ctx.fillStyle="#dbe7e5";
    ctx.beginPath();
    ctx.ellipse(0,0,10,12,0,0,Math.PI*2);
    ctx.fill();
    ctx.strokeStyle=pet.color;
    ctx.lineWidth=2;
    ctx.stroke();

    // 의료 십자
    ctx.fillStyle="#35bf78";
    ctx.fillRect(-2,-6,4,12);
    ctx.fillRect(-6,-2,12,4);

    // 양쪽 치료 팔
    ctx.strokeStyle="#a8b8b9";
    ctx.lineWidth=3;
    ctx.beginPath();
    ctx.moveTo(-8,1);ctx.lineTo(-15,6+Math.sin(t*4)*2);
    ctx.moveTo(8,1);ctx.lineTo(15,6-Math.sin(t*4)*2);
    ctx.stroke();

    if(mode.detail>=3){
      ctx.fillStyle=pet.color;
      ctx.beginPath();ctx.arc(-15,7+Math.sin(t*4)*2,2.2,0,Math.PI*2);ctx.fill();
      ctx.beginPath();ctx.arc(15,7-Math.sin(t*4)*2,2.2,0,Math.PI*2);ctx.fill();
    }

  }else if(owner.petId==="raven"){

    // 날개
    ctx.fillStyle="#5e397f";
    ctx.beginPath();
    ctx.moveTo(-2,-2);
    ctx.lineTo(-18,-9-ravenFlap);
    ctx.lineTo(-12,3);
    ctx.lineTo(-3,6);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(2,-2);
    ctx.lineTo(18,-9-ravenFlap);
    ctx.lineTo(12,3);
    ctx.lineTo(3,6);
    ctx.closePath();
    ctx.fill();

    // 몸통과 머리
    ctx.fillStyle="#21152e";
    ctx.beginPath();ctx.ellipse(0,0,6,10,0,0,Math.PI*2);ctx.fill();
    ctx.beginPath();ctx.arc(4,-8,5,0,Math.PI*2);ctx.fill();

    // 부리와 센서 눈
    ctx.fillStyle="#b783ff";
    ctx.beginPath();ctx.moveTo(8,-9);ctx.lineTo(15,-7);ctx.lineTo(8,-5);ctx.closePath();ctx.fill();
    ctx.fillStyle="#f1d7ff";
    ctx.beginPath();ctx.arc(5,-9,1.5,0,Math.PI*2);ctx.fill();

    // 꼬리깃
    ctx.fillStyle="#38214e";
    ctx.beginPath();ctx.moveTo(-3,7);ctx.lineTo(-7,18);ctx.lineTo(0,12);ctx.lineTo(7,18);ctx.lineTo(3,7);ctx.closePath();ctx.fill();

  }else if(owner.petId==="guardian"){
    // 외부 방어막
    if(mode.detail>=3){
      ctx.strokeStyle="rgba(255,225,107,.28)";
      ctx.lineWidth=2;
      ctx.beginPath();ctx.arc(0,0,17+Math.sin(t*3)*1.5,0,Math.PI*2);ctx.stroke();
    }

    // 회전 링 2개
    for(let i=0;i<2;i++){
      ctx.save();
      ctx.rotate(t*(i?-.9:1.1)+i*Math.PI/2);
      ctx.strokeStyle=i?"rgba(255,255,225,.55)":pet.color;
      ctx.lineWidth=2.2;
      ctx.beginPath();
      ctx.ellipse(0,0,15,6,0,0,Math.PI*2);
      ctx.stroke();
      ctx.restore();
    }

    // 중앙 프리즘
    const g=ctx.createRadialGradient(-2,-2,0,0,0,10);
    g.addColorStop(0,"#fffde0");
    g.addColorStop(.35,pet.color);
    g.addColorStop(1,"#665720");
    ctx.fillStyle=g;
    ctx.beginPath();ctx.arc(0,0,9,0,Math.PI*2);ctx.fill();

    ctx.fillStyle="#fffbd0";
    ctx.beginPath();ctx.arc(-2,-2,2,0,Math.PI*2);ctx.fill();

  }else if(owner.petId==="prismFox"){
    const wag=Math.sin(t*7)*5;
    ctx.fillStyle="#d9a1c8";ctx.beginPath();ctx.ellipse(0,1,11,7,0,0,Math.PI*2);ctx.fill();
    ctx.beginPath();ctx.arc(10,-5,7,0,Math.PI*2);ctx.fill();
    ctx.beginPath();ctx.moveTo(5,-10);ctx.lineTo(7,-18);ctx.lineTo(11,-11);ctx.closePath();ctx.fill();
    ctx.beginPath();ctx.moveTo(12,-11);ctx.lineTo(17,-18);ctx.lineTo(18,-8);ctx.closePath();ctx.fill();
    ctx.fillStyle="#24162b";ctx.beginPath();ctx.arc(8,-6,1.8,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(13,-6,1.8,0,Math.PI*2);ctx.fill();
    for(let i=0;i<3;i++){ctx.strokeStyle=i===1?"#ffd6f2":pet.color;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-8,1+i);ctx.quadraticCurveTo(-19,-8+i*5,-24+wag*.4,-2+i*4);ctx.stroke();}
  }else if(owner.petId==="scrapCat"){
    ctx.fillStyle="#68756f";ctx.beginPath();ctx.ellipse(0,2,10,7,0,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(9,-5,7,0,Math.PI*2);ctx.fill();
    ctx.beginPath();ctx.moveTo(4,-10);ctx.lineTo(5,-17);ctx.lineTo(10,-11);ctx.closePath();ctx.fill();ctx.beginPath();ctx.moveTo(11,-11);ctx.lineTo(16,-17);ctx.lineTo(17,-8);ctx.closePath();ctx.fill();
    ctx.fillStyle=pet.color;ctx.beginPath();ctx.arc(7,-5,1.7,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(12,-5,1.7,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle="#8aa099";ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(-9,2);ctx.quadraticCurveTo(-18,-6,-19+Math.sin(t*6)*4,-12);ctx.stroke();
  }else if(owner.petId==="nightOwl"){
    const flap=Math.sin(t*5)*5;ctx.fillStyle="#3d4766";
    ctx.beginPath();ctx.moveTo(-2,2);ctx.lineTo(-20,-5-flap);ctx.lineTo(-10,8);ctx.closePath();ctx.fill();ctx.beginPath();ctx.moveTo(2,2);ctx.lineTo(20,-5-flap);ctx.lineTo(10,8);ctx.closePath();ctx.fill();
    ctx.fillStyle="#59698f";ctx.beginPath();ctx.ellipse(0,0,8,11,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#dce7ff";ctx.beginPath();ctx.arc(-3,-5,3.2,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(3,-5,3.2,0,Math.PI*2);ctx.fill();ctx.fillStyle="#182038";ctx.beginPath();ctx.arc(-3,-5,1.3,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(3,-5,1.3,0,Math.PI*2);ctx.fill();
  }else if(owner.petId==="nanoBee"){
    for(let i=0;i<7;i++){const a=t*3+i*.9;const x=Math.cos(a)*10;const y=Math.sin(a*1.3)*7;ctx.fillStyle=i%2?"#d9ff58":"#34412a";ctx.beginPath();ctx.ellipse(x,y,3,2,a,0,Math.PI*2);ctx.fill();}
  }else if(owner.petId==="aegisTurtle"){
    ctx.fillStyle="#3c716b";ctx.beginPath();ctx.ellipse(0,2,13,9,0,0,Math.PI*2);ctx.fill();ctx.strokeStyle=pet.color;ctx.lineWidth=2;ctx.stroke();
    ctx.fillStyle="#68a89a";ctx.beginPath();ctx.arc(13,0,5,0,Math.PI*2);ctx.fill();ctx.fillStyle="#d9fff7";ctx.beginPath();ctx.arc(15,-1,1.2,0,Math.PI*2);ctx.fill();
    if(mode.detail>=4){ctx.strokeStyle="rgba(109,230,211,.55)";ctx.beginPath();ctx.arc(0,2,17+Math.sin(t*3),0,Math.PI*2);ctx.stroke();}
  }else if(owner.petId==="phoenix"){
    const flap=Math.sin(t*7)*6;ctx.fillStyle="#ff7b42";ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(-20,-8-flap);ctx.lineTo(-8,7);ctx.closePath();ctx.fill();ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(20,-8-flap);ctx.lineTo(8,7);ctx.closePath();ctx.fill();
    ctx.fillStyle="#ffd46b";ctx.beginPath();ctx.ellipse(0,0,6,10,0,0,Math.PI*2);ctx.fill();ctx.fillStyle="#ff5a2e";ctx.beginPath();ctx.moveTo(-4,7);ctx.lineTo(0,20+Math.sin(t*8)*3);ctx.lineTo(4,7);ctx.closePath();ctx.fill();
  }else if(owner.petId==="frostSprite"){
    ctx.fillStyle="rgba(205,252,255,.86)";ctx.beginPath();ctx.arc(0,0,7,0,Math.PI*2);ctx.fill();ctx.strokeStyle=pet.color;ctx.lineWidth=2;for(let i=0;i<6;i++){const a=i*Math.PI/3+t*.3;ctx.beginPath();ctx.moveTo(Math.cos(a)*8,Math.sin(a)*8);ctx.lineTo(Math.cos(a)*16,Math.sin(a)*16);ctx.stroke();}
  }else if(owner.petId==="sparkImp"){
    ctx.fillStyle="#365f83";ctx.beginPath();ctx.arc(0,0,8,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.moveTo(-5,-6);ctx.lineTo(-8,-15);ctx.lineTo(-1,-8);ctx.closePath();ctx.fill();ctx.beginPath();ctx.moveTo(5,-6);ctx.lineTo(8,-15);ctx.lineTo(1,-8);ctx.closePath();ctx.fill();ctx.fillStyle="#dff7ff";ctx.beginPath();ctx.arc(-3,-1,1.5,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(3,-1,1.5,0,Math.PI*2);ctx.fill();ctx.strokeStyle=pet.color;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(7,4);ctx.lineTo(14,8);ctx.lineTo(10,13);ctx.stroke();
  }else if(owner.petId==="crystalGolem"){
    ctx.fillStyle="#8b78b8";ctx.fillRect(-7,-6,14,15);ctx.fillStyle="#cfc3f2";ctx.beginPath();ctx.moveTo(-9,-7);ctx.lineTo(-4,-16);ctx.lineTo(0,-7);ctx.closePath();ctx.fill();ctx.beginPath();ctx.moveTo(2,-7);ctx.lineTo(7,-16);ctx.lineTo(10,-6);ctx.closePath();ctx.fill();ctx.fillStyle="#fff";ctx.beginPath();ctx.arc(-3,-1,1.5,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(3,-1,1.5,0,Math.PI*2);ctx.fill();
  }else if(owner.petId==="moonRabbit"){
    ctx.fillStyle="#eef3ff";ctx.beginPath();ctx.ellipse(0,2,9,8,0,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(7,-5,7,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.ellipse(4,-15,3,9,-.15,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.ellipse(10,-15,3,9,.15,0,Math.PI*2);ctx.fill();ctx.fillStyle="#8e6cff";ctx.beginPath();ctx.arc(5,-5,1.4,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(10,-5,1.4,0,Math.PI*2);ctx.fill();ctx.fillStyle="#d9d0ff";ctx.beginPath();ctx.arc(-8,3,4,0,Math.PI*2);ctx.fill();
  }else if(owner.petId==="voidJelly"){
    const pulse=1+Math.sin(t*4)*.08;ctx.scale(pulse,pulse);ctx.fillStyle="rgba(184,117,255,.62)";ctx.beginPath();ctx.arc(0,-2,10,Math.PI,0);ctx.lineTo(10,2);ctx.quadraticCurveTo(0,12,-10,2);ctx.closePath();ctx.fill();ctx.strokeStyle=pet.color;ctx.lineWidth=2;for(let i=-2;i<=2;i++){ctx.beginPath();ctx.moveTo(i*4,4);ctx.quadraticCurveTo(i*4+Math.sin(t*4+i)*3,12,i*4,18);ctx.stroke();}
  }else if(owner.petId==="rubyLion"){
    ctx.fillStyle="#9d3e3e";ctx.beginPath();ctx.arc(0,0,12,0,Math.PI*2);ctx.fill();ctx.fillStyle="#d66a54";ctx.beginPath();ctx.arc(2,0,8,0,Math.PI*2);ctx.fill();ctx.fillStyle="#ffd289";ctx.beginPath();ctx.arc(-2,-2,1.5,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(4,-2,1.5,0,Math.PI*2);ctx.fill();ctx.fillStyle="#44211e";ctx.beginPath();ctx.arc(1,2,1.8,0,Math.PI*2);ctx.fill();
  }else{
    ctx.fillStyle=pet.color;
    ctx.beginPath();
    ctx.arc(0,0,9,0,Math.PI*2);
    ctx.fill();
  }

  /*
    고급/초고퀄리티 전용 펫 세부 표현.
    상태등, 기계 관절, 보조 디스플레이, 궤도 에너지 입자를
    펫마다 서로 다르게 추가한다.
  */
  if(mode.detail>=4){
    ctx.shadowBlur=0;

    if(owner.petId==="drone"){
      ctx.fillStyle="#ff5d6c";
      ctx.beginPath();ctx.arc(-6,-1,1.4,0,Math.PI*2);ctx.fill();
      ctx.fillStyle="#68ffb0";
      ctx.beginPath();ctx.arc(6,-1,1.4,0,Math.PI*2);ctx.fill();

      ctx.strokeStyle="rgba(180,230,255,.58)";
      ctx.lineWidth=.8;
      ctx.beginPath();ctx.moveTo(-8,4);ctx.lineTo(8,4);ctx.stroke();

    }else if(owner.petId==="hound"){
      ctx.fillStyle="#8f9ca1";
      for(const [x,y] of [[-9,6],[-3,6],[6,6],[10,5]]){
        ctx.beginPath();ctx.arc(x,y,1.8,0,Math.PI*2);ctx.fill();
      }

      ctx.strokeStyle="rgba(255,176,103,.72)";
      ctx.lineWidth=1;
      ctx.strokeRect(-10,-4,4,3);

    }else if(owner.petId==="medicBot"){
      ctx.fillStyle="rgba(20,70,55,.9)";
      ctx.fillRect(-5,6,10,3.5);
      ctx.fillStyle="#7affb8";
      ctx.fillRect(-3.5,7,7*(.45+.45*Math.sin(t*2.1)**2),1.4);

      ctx.strokeStyle="rgba(98,236,160,.32)";
      ctx.lineWidth=1.4;
      ctx.beginPath();
      ctx.arc(0,0,20+Math.sin(t*2.5)*2,0,Math.PI*2);
      ctx.stroke();

    }else if(owner.petId==="raven"){
      ctx.strokeStyle="rgba(196,137,255,.72)";
      ctx.lineWidth=1;
      ctx.beginPath();
      ctx.moveTo(-14,-6-ravenFlap*.55);ctx.lineTo(-7,1);
      ctx.moveTo(14,-6-ravenFlap*.55);ctx.lineTo(7,1);
      ctx.stroke();

      ctx.fillStyle="rgba(183,131,255,.72)";
      for(let i=0;i<3;i++){
        const a=t*1.4+i*2.09;
        ctx.beginPath();
        ctx.arc(Math.cos(a)*13,Math.sin(a)*6+8,1.2,0,Math.PI*2);
        ctx.fill();
      }

    }else if(owner.petId==="guardian"){
      for(let i=0;i<3;i++){
        const a=t*(1.1+i*.15)+i*Math.PI*2/3;
        const ox=Math.cos(a)*20;
        const oy=Math.sin(a)*8;
        ctx.fillStyle=i===0?"#fffbd0":pet.color;
        ctx.beginPath();ctx.arc(ox,oy,2.2,0,Math.PI*2);ctx.fill();
      }
    }
  }

  if(mode.detail>=7 && mode.glow){
    ctx.globalCompositeOperation="screen";
    ctx.fillStyle=pet.color;

    for(let i=0;i<4;i++){
      const a=t*(1.4+i*.12)+i*Math.PI/2;
      const radius=17+i*2;
      ctx.globalAlpha=.12+.06*(i%2);
      ctx.beginPath();
      ctx.arc(
        Math.cos(a)*radius,
        Math.sin(a)*radius*.42,
        1.6+i*.35,
        0,
        Math.PI*2
      );
      ctx.fill();
    }

    ctx.globalAlpha=1;
    ctx.globalCompositeOperation="source-over";
  }

  ctx.restore();
}


/* =========================================================
   대시 / 궁극기
========================================================= */

function dash(){

  if(
    !player ||
    player.dead ||
    player.dashCooldown>
      0
  ){

    return;

  }

  let dx=
    input.moveX;

  let dy=
    input.moveY;

  if(
    Math.hypot(
      dx,
      dy
    )<
    .1
  ){

    dx=
      Math.cos(
        player.angle
      );

    dy=
      Math.sin(
        player.angle
      );

  }

  const length=
    Math.hypot(
      dx,
      dy
    ) ||
    1;

  dx /=
    length;

  dy /=
    length;

  player.x +=
    dx*
    165;

  player.y +=
    dy*
    165;

  player.invincible=
    .2;

  player.dashCooldown=
    2;

  playSfx("dash");

  for(let i=0;i<7;i++){
    addParticle({
      type:"smoke",
      x:player.x-dx*random(20,90)+random(-12,12),
      y:player.y-dy*random(20,90)+random(-12,12),
      vx:-dx*random(20,70)+random(-18,18),
      vy:-dy*random(20,70)+random(-18,18),
      size:random(4,10),
      grow:18,
      color:"#71dff5",
      life:.28,
      maxLife:.28
    });
  }

}

function getSelectedUltimate(jobId){
  const job=JOBS[jobId] || JOBS.soldier;
  const savedId=save.ultimateBranches?.[jobId];
  return job.ultimates.find(item=>item.id===savedId) || job.ultimates[0];
}

function renderUltimateChoices(){
  const grid=ui.ultimateBranchGrid || $("ultimateBranchGrid");
  if(!grid || !player) return;

  grid.innerHTML="";
  const job=JOBS[player.job] || JOBS.soldier;
  const selected=getSelectedUltimate(player.job);

  for(const ultimate of job.ultimates){
    const card=document.createElement("div");
    card.className="card"+(selected.id===ultimate.id?" selected":"");

    const title=document.createElement("h3");
    title.textContent=(selected.id===ultimate.id?"✓ ":"")+ultimate.name;

    const desc=document.createElement("p");
    desc.textContent=ultimate.desc;

    const button=document.createElement("button");
    button.className=selected.id===ultimate.id?"btn":"btn primary";
    button.textContent=selected.id===ultimate.id?"사용 중":"선택";
    button.disabled=selected.id===ultimate.id;
    button.onclick=()=>{
      save.ultimateBranches[player.job]=ultimate.id;
      persist();
      renderUltimateChoices();
      showMessage("궁극기 변경",ultimate.name);
    };

    card.append(title,desc,button);
    grid.append(card);
  }
}

function ultimateTargets(radius=700,limit=120){
  return enemies
    .filter(enemy=>!enemy.dead&&distance(player,enemy)<=radius)
    .sort((a,b)=>distance(player,a)-distance(player,b))
    .slice(0,limit);
}

function useUltimate(){

  if(!player || player.ultimate<100){
    return;
  }

  player.ultimate=0;
  playSfx("ultimate");

  const chosen=getSelectedUltimate(player.job);
  const id=chosen.id;
  const targets=ultimateTargets(760,120);

  if(id==="carpetStrike"){
    for(const enemy of targets){
      damageEnemy(enemy,360,player,{silentText:true});
      if(runRandom()<.18) createExplosionVisual(enemy.x,enemy.y,70);
    }
    createExplosionVisual(player.x,player.y,210);

  }else if(id==="bunkerBuster"){
    const target=[...enemies].filter(e=>!e.dead).sort((a,b)=>(Number(b.boss)*100000+b.maxHp)-(Number(a.boss)*100000+a.maxHp))[0];
    if(target){
      damageEnemy(target,target.boss?1800:1200,player,{silentText:false});
      createExplosionVisual(target.x,target.y,240);
      for(const enemy of enemies){
        if(!enemy.dead&&distance(target,enemy)<220) damageEnemy(enemy,420,player,{silentText:true});
      }
    }

  }else if(id==="zeroTime"){
    for(const enemy of targets){
      enemy.slow=Math.max(enemy.slow||0,10);
      damageEnemy(enemy,110,player,{silentText:true});
    }

  }else if(id==="secondChance"){
    player.hp=Math.min(player.maxHp,player.hp+player.maxHp*.58);
    player.dashCooldown=0;
    player.meleeCooldown=0;
    player.invincible=Math.max(player.invincible,1.4);
    addFloatingText(player.x,player.y-24,"SECOND CHANCE","#b8efff",15);

  }else if(id==="elementStorm"){
    for(const enemy of targets){
      damageEnemy(enemy,220,player,{silentText:true});
      enemy.burn=Math.max(enemy.burn||0,7);
      enemy.poison=Math.max(enemy.poison||0,8);
      enemy.slow=Math.max(enemy.slow||0,6);
    }
    createExplosionVisual(player.x,player.y,200);

  }else if(id==="chainReaction"){
    for(const enemy of targets.slice(0,28)){
      damageEnemy(enemy,460,player,{silentText:true});
      createExplosionVisual(enemy.x,enemy.y,96);
    }

  }else if(id==="phantomRush"){
    player.invincible=Math.max(player.invincible,3.5);
    player.dashCooldown=0;
    for(const enemy of targets.filter(e=>distance(player,e)<360)){
      damageEnemy(enemy,420,player,{silentText:true});
    }
    for(let i=0;i<24;i++) addParticle({type:"smoke",x:player.x+random(-80,80),y:player.y+random(-80,80),vx:random(-90,90),vy:random(-90,90),size:random(4,11),grow:14,color:"#71dff5",life:.5,maxLife:.5});

  }else if(id==="expressStorm"){
    for(const enemy of targets.slice(0,48)){
      damageEnemy(enemy,300,player,{silentText:true});
      if(runRandom()<.22) createHitEffect(enemy.x,enemy.y,"#9cf3ff",false);
    }

  }else if(id==="immortalFortress"){
    player.maxShield=Math.max(player.maxShield||0,140);
    player.shield=Math.max(player.shield||0,140);
    player.invincible=Math.max(player.invincible,5);
    createExplosionVisual(player.x,player.y,150);

  }else if(id==="counterPulse"){
    let removed=0;
    for(let i=enemyBullets.length-1;i>=0;i--){
      if(distance(player,enemyBullets[i])<520){enemyBullets.splice(i,1);removed++;}
    }
    const damage=280+Math.min(720,removed*18);
    for(const enemy of targets.filter(e=>distance(player,e)<520)) damageEnemy(enemy,damage,player,{silentText:true});
    player.shield=Math.max(player.shield||0,70);
    createExplosionVisual(player.x,player.y,230);

  }else if(id==="massHeal"){
    for(const member of players.values()){
      if(member.dead) continue;
      member.hp=Math.min(member.maxHp,member.hp+member.maxHp*.72);
      member.maxShield=Math.max(member.maxShield||0,45);
      member.shield=Math.max(member.shield||0,45);
    }
    createExplosionVisual(player.x,player.y,140);

  }else if(id==="reviveWave"){
    for(const member of players.values()){
      if(member.dead||member.downed){
        member.dead=false;member.downed=false;member.downTimer=0;member.reviveProgress=0;
        member.hp=Math.max(member.maxHp*.5,1);
      }else{
        member.hp=Math.min(member.maxHp,member.hp+member.maxHp*.42);
      }
    }
    createExplosionVisual(player.x,player.y,180);

  }else if(id==="droneArmy"){
    const list=targets.slice(0,36);
    for(const enemy of list){
      const angle=Math.atan2(enemy.y-player.y,enemy.x-player.x);
      if(bullets.length>=MAX_BULLETS) break;
      bullets.push({id:createId(),x:player.x,y:player.y,vx:Math.cos(angle)*1250,vy:Math.sin(angle)*1250,damage:180*(1+player.level*.02),radius:4,life:1.2,ownerId:player.id,weaponId:"pet",colorType:"power",color:"#72e9ff",pierce:3,blast:0,chain:0,instantKill:false,split:false,hitIds:[],hitObjectiveIds:[]});
    }

  }else if(id==="overclockNetwork"){
    player.petFireTimer=0;
    player.petHealTimer=0;
    const list=targets.slice(0,24);
    for(const enemy of list){
      damageEnemy(enemy,260,player,{silentText:true});
      createHitEffect(enemy.x,enemy.y,"#63f0ff",false);
    }
    player.shield=Math.max(player.shield||0,55);

  }else if(id==="inferno"){
    for(const enemy of targets.filter(e=>distance(player,e)<650)){
      damageEnemy(enemy,260,player,{silentText:true});
      enemy.burn=Math.max(enemy.burn||0,12);
    }
    createExplosionVisual(player.x,player.y,260);

  }else if(id==="firebreak"){
    for(let i=enemyBullets.length-1;i>=0;i--){
      if(distance(player,enemyBullets[i])<600) enemyBullets.splice(i,1);
    }
    for(const enemy of targets.filter(e=>distance(player,e)<560)) damageEnemy(enemy,540,player,{silentText:true});
    player.invincible=Math.max(player.invincible,2.2);
    createExplosionVisual(player.x,player.y,300);
  }

  showMessage(chosen.name,chosen.desc);

}

/* =========================================================
   웨이브
========================================================= */


function updateVirtualTime(dt){
  gameClockMinutes=(gameClockMinutes+dt*GAME_MINUTES_PER_REAL_SECOND)%1440;
  const hour=gameClockMinutes/60;

  timeOfDay=
    hour>=5 && hour<7 ? "dawn" :
    hour>=7 && hour<11 ? "morning" :
    hour>=11 && hour<16 ? "noon" :
    hour>=16 && hour<20 ? "evening" :
    "night";
}

function formatGameTime(){
  const total=Math.floor(gameClockMinutes)%1440;
  const h=Math.floor(total/60);
  const m=total%60;
  const label=
    timeOfDay==="dawn" ? "새벽" :
    timeOfDay==="morning" ? "아침" :
    timeOfDay==="noon" ? "점심" :
    timeOfDay==="evening" ? "저녁" :
    "밤";

  return `${String(h).padStart(2,"0")}:${String(m).padStart(2,"0")} · ${label}`;
}

function drawAtmosphere(){
  const mode=GRAPHICS_MODES[graphicsMode] || GRAPHICS_MODES.normal;
  const hour=gameClockMinutes/60;
  const cinematic=mode.style==="cinematic";
  const neon=mode.style==="neon";

  /*
    낮에는 실제로 화면 전체를 밝게, 밤에는 확실히 어둡게 만든다.
    새벽·아침·점심·저녁·밤이 서로 다른 색조를 가진다.
  */
  ctx.save();

  if(timeOfDay==="dawn"){
    const dawn=ctx.createLinearGradient(0,0,0,HEIGHT);
    dawn.addColorStop(0,cinematic?"rgba(94,120,178,.25)":"rgba(102,126,188,.20)");
    dawn.addColorStop(.48,"rgba(255,171,110,.16)");
    dawn.addColorStop(1,"rgba(255,218,174,.08)");
    ctx.fillStyle=dawn;
    ctx.fillRect(0,0,WIDTH,HEIGHT);

    if(mode.detail>=3){
      const sun=ctx.createRadialGradient(WIDTH*.18,HEIGHT*.22,0,WIDTH*.18,HEIGHT*.22,cinematic?330:230);
      sun.addColorStop(0,"rgba(255,220,170,.28)");
      sun.addColorStop(.3,"rgba(255,174,105,.12)");
      sun.addColorStop(1,"rgba(255,150,80,0)");
      ctx.fillStyle=sun;
      ctx.fillRect(0,0,WIDTH,HEIGHT);
    }

  }else if(timeOfDay==="morning"){
    /* 아침은 가장 산뜻하고 밝은 청백색 */
    ctx.fillStyle=cinematic?"rgba(192,226,244,.16)":"rgba(205,235,250,.13)";
    ctx.fillRect(0,0,WIDTH,HEIGHT);

    if(mode.detail>=3){
      const sun=ctx.createRadialGradient(WIDTH*.28,HEIGHT*.12,0,WIDTH*.28,HEIGHT*.12,cinematic?420:300);
      sun.addColorStop(0,"rgba(255,244,203,.26)");
      sun.addColorStop(.36,"rgba(255,235,180,.10)");
      sun.addColorStop(1,"rgba(255,240,200,0)");
      ctx.fillStyle=sun;
      ctx.fillRect(0,0,WIDTH,HEIGHT);
    }

  }else if(timeOfDay==="noon"){
    /* 점심은 그림이 가장 또렷하게 보이는 최고 밝기 */
    ctx.fillStyle=cinematic?"rgba(225,242,250,.18)":"rgba(232,247,255,.16)";
    ctx.fillRect(0,0,WIDTH,HEIGHT);

    if(mode.detail>=4){
      const sun=ctx.createRadialGradient(WIDTH*.58,HEIGHT*.04,0,WIDTH*.58,HEIGHT*.04,cinematic?520:340);
      sun.addColorStop(0,"rgba(255,252,225,.24)");
      sun.addColorStop(.4,"rgba(235,248,255,.08)");
      sun.addColorStop(1,"rgba(235,248,255,0)");
      ctx.fillStyle=sun;
      ctx.fillRect(0,0,WIDTH,HEIGHT);
    }

  }else if(timeOfDay==="evening"){
    const evening=ctx.createLinearGradient(0,0,0,HEIGHT);
    evening.addColorStop(0,"rgba(255,91,76,.12)");
    evening.addColorStop(.48,cinematic?"rgba(255,145,72,.20)":"rgba(255,132,66,.17)");
    evening.addColorStop(1,"rgba(88,47,103,.17)");
    ctx.fillStyle=evening;
    ctx.fillRect(0,0,WIDTH,HEIGHT);

    if(mode.detail>=3){
      const sun=ctx.createRadialGradient(WIDTH*.82,HEIGHT*.38,0,WIDTH*.82,HEIGHT*.38,cinematic?380:260);
      sun.addColorStop(0,"rgba(255,164,82,.24)");
      sun.addColorStop(.38,"rgba(255,92,68,.10)");
      sun.addColorStop(1,"rgba(255,80,60,0)");
      ctx.fillStyle=sun;
      ctx.fillRect(0,0,WIDTH,HEIGHT);
    }

    /* 18시 이후부터 밤으로 갈수록 점점 어두워진다. */
    const eveningDark=clamp((hour-18)/2,0,1)*.28;
    if(eveningDark>0){
      ctx.fillStyle=`rgba(7,13,28,${eveningDark})`;
      ctx.fillRect(0,0,WIDTH,HEIGHT);
    }

  }else{
    /* 밤은 낮과 확실히 구별되도록 강한 어둠과 푸른 색조를 적용한다. */
    const nightAlpha=cinematic?.72:neon?.64:mode.detail===0?.58:.68;
    ctx.fillStyle=`rgba(3,8,22,${nightAlpha})`;
    ctx.fillRect(0,0,WIDTH,HEIGHT);

    if(mode.detail>=3){
      const moon=ctx.createRadialGradient(WIDTH*.8,HEIGHT*.12,0,WIDTH*.8,HEIGHT*.12,cinematic?440:300);
      moon.addColorStop(0,cinematic?"rgba(150,198,238,.18)":"rgba(100,180,255,.16)");
      moon.addColorStop(.35,"rgba(70,125,190,.08)");
      moon.addColorStop(1,"rgba(20,45,80,0)");
      ctx.fillStyle=moon;
      ctx.fillRect(0,0,WIDTH,HEIGHT);
    }

    if(neon && mode.detail>=4){
      /* 고급 모드는 밤에 네온 대비가 강하게 보인다. */
      ctx.globalCompositeOperation="screen";
      ctx.fillStyle="rgba(15,40,72,.08)";
      ctx.fillRect(0,0,WIDTH,HEIGHT);
      ctx.globalCompositeOperation="source-over";
    }
  }

  ctx.restore();

  if(weather==="fog"){
    /*
      정전형 안개:
      플레이어 주변만 시야가 열리고 바깥은 거의 완전히 회색으로 가린다.
      화면 마지막 단계에서 덮기 때문에 건물·적·탄환까지 실제로 보이지 않는다.
    */
    ctx.save();

    const localPlayer=player && !player.dead ? player : null;
    const sightCenter=localPlayer
      ? project(localPlayer.x,localPlayer.y,0)
      : {x:WIDTH/2,y:HEIGHT/2};

    const baseSight=IS_MOBILE ? 150 : 205;
    const detailBonus=mode.detail>=7 ? 34 : mode.detail>=4 ? 18 : 0;
    const sightRadius=baseSight+detailBonus;
    const feather=Math.max(42,sightRadius*.30);

    const blackout=ctx.createRadialGradient(
      sightCenter.x,
      sightCenter.y,
      Math.max(12,sightRadius-feather),
      sightCenter.x,
      sightCenter.y,
      sightRadius+feather
    );

    blackout.addColorStop(0,"rgba(150,158,164,0)");
    blackout.addColorStop(.56,"rgba(150,158,164,.06)");
    blackout.addColorStop(.78,"rgba(145,151,156,.82)");
    blackout.addColorStop(1,"rgba(132,138,143,.985)");

    ctx.fillStyle=blackout;
    ctx.fillRect(0,0,WIDTH,HEIGHT);

    /* 시야 경계의 흐릿한 안개 고리. */
    if(mode.detail>=2){
      ctx.globalCompositeOperation="screen";
      ctx.strokeStyle=mode.style==="cinematic"
        ? "rgba(226,232,235,.18)"
        : "rgba(226,232,235,.12)";
      ctx.lineWidth=mode.detail>=7 ? 22 : 14;
      ctx.beginPath();
      ctx.arc(sightCenter.x,sightCenter.y,sightRadius*.92,0,Math.PI*2);
      ctx.stroke();
      ctx.globalCompositeOperation="source-over";
    }

    /* 초고퀄리티에서만 시야 안쪽에 아주 얕은 움직이는 안개 결을 추가한다. */
    if(mode.detail>=7){
      const fogTime=performance.now()*.00012;
      for(let i=0;i<4;i++){
        const fx=sightCenter.x+Math.sin(fogTime*(1+i*.13)+i*1.7)*sightRadius*.48;
        const fy=sightCenter.y+Math.cos(fogTime*(.8+i*.09)+i)*sightRadius*.33;
        const fogGlow=ctx.createRadialGradient(fx,fy,0,fx,fy,sightRadius*.55);
        fogGlow.addColorStop(0,"rgba(225,230,232,.055)");
        fogGlow.addColorStop(1,"rgba(225,230,232,0)");
        ctx.fillStyle=fogGlow;
        ctx.fillRect(
          sightCenter.x-sightRadius,
          sightCenter.y-sightRadius,
          sightRadius*2,
          sightRadius*2
        );
      }
    }

    ctx.restore();
  }

  if(mode.postFx){
    const vignette=ctx.createRadialGradient(
      WIDTH/2,HEIGHT/2,Math.min(WIDTH,HEIGHT)*.2,
      WIDTH/2,HEIGHT/2,Math.max(WIDTH,HEIGHT)*.72
    );
    vignette.addColorStop(0,"rgba(0,0,0,0)");
    vignette.addColorStop(.72,cinematic?"rgba(0,0,0,.035)":"rgba(0,0,0,.055)");
    vignette.addColorStop(1,cinematic?"rgba(0,0,0,.43)":"rgba(0,0,0,.28)");
    ctx.fillStyle=vignette;
    ctx.fillRect(0,0,WIDTH,HEIGHT);

    if(cinematic && mode.detail>=7){
      /* 초고퀄리티 전용 아주 약한 필름 하이라이트 */
      const bloom=ctx.createLinearGradient(0,0,WIDTH,HEIGHT);
      bloom.addColorStop(0,"rgba(255,255,255,.025)");
      bloom.addColorStop(.5,"rgba(255,255,255,0)");
      bloom.addColorStop(1,"rgba(110,155,205,.025)");
      ctx.fillStyle=bloom;
      ctx.fillRect(0,0,WIDTH,HEIGHT);
    }
  }
}


function chooseWeather(){

  const values=[
    "clear",
    "clear",
    "rain",
    "rain",
    "heavyRain",
    "fog"
  ];

  weather=
    values[
      Math.floor(
        runRandom()*
        values.length
      )
    ];

}

function startWave(){

  wave++;

  state=
    "playing";

  const route=
    ROUTES[
      selectedRoute
    ] ||
    ROUTES.safe;

  currentRoute=
    selectedRoute;

  eliteWave=
    Boolean(
      route.forceElite
    ) ||
    wave%
    7===
    0;

  mission={

    type:
      "exterminate",

    target:0,

    progress:0,

    timer:0

  };

  objectives.length=
    0;

  let amount=
    Math.floor(
      (
        7+
        wave*
        1.65
      )*
      route.enemyMult
    );

  amount=
    Math.min(
      amount,
      MAX_ENEMIES-
      5
    );

  spawnRemaining=
    Math.max(
      0,
      amount
    );

  spawnTimer=
    0;

  if(
    wave%
    10===
    0
  ){

    spawnBoss();

  }

  if(
    route.extraBoss &&
    wave%
    10!==
    0
  ){

    spawnBoss();

  }

  chooseWeather();

  playSfx("waveStart");

  showMessage(
    eliteWave
      ?
      `⚠ ELITE WAVE ${wave}`
      :
      `WAVE ${wave}`,
    MISSION_NAMES[
      mission.type
    ]
  );

}

function missionComplete(){

  return (
    spawnRemaining===
      0 &&
    enemies.every(
      enemy =>
        enemy.dead
    )
  );

}

function completeWave(){

  if(
    state!==
    "playing"
  ){

    return;

  }

  state=
    "waveComplete";

  input.firing=
    false;

  bullets.length=
    0;

  enemyBullets.length=
    0;

  currentBoss=
    null;

  if(
    wave%
    5===
    0
  ){

    player.hp=
      player.maxHp;

  }

  money +=
    Math.floor(
      (
        120+
        wave*
        30
      )*
      (
        ROUTES[
          currentRoute
        ]?.rewardMult ||
        1
      )*
      getMultiplayerMoneyMultiplier()
    );

  score +=
    getDifficultyAdjustedScore(
      wave*
      120
    );

  /*
    모바일 성능을 위해 매 킬마다 localStorage를 쓰지 않고,
    웨이브 완료 시점에 이번 판 누적 처치를 영구 프로필에 저장한다.
  */
  syncPersistentRunKills({persistNow:true});

  /*
    v91:
    랭킹은 웨이브마다 실시간 전송하지 않는다.
    사망, 메인 화면 복귀, 페이지 종료 시점에만 한 번 제출한다.
  */

  playSfx("waveComplete");

  if(multiplayer.active && multiplayer.isHost){
    sendCriticalRoomEvent("wave_complete",{wave,score,money});
  }

  setTimeout(
    openShop,
    250
  );

}

/* =========================================================
   상점
========================================================= */

/*
  상점 경제 UI를 한 번에 다시 계산한다.
  무기/펫/근접무기/강화 중 무엇을 구매해도
  남은 돈과 모든 구매 가능/불가 표시가 즉시 갱신된다.
*/
function syncShopEconomyUI(options={}){

  const clearUpgradeResult=
    Boolean(options.clearUpgradeResult);

  if(ui.shopMoney){
    ui.shopMoney.textContent=
      formatNumber(money);
  }

  if(ui.money){
    ui.money.textContent=
      formatNumber(money);
  }

  if(!player){
    return;
  }

  renderWeapons();
  renderUpgrade();
  renderPets();
  renderMelee();
  renderFusions();
  renderUltimateChoices();

  if(
    clearUpgradeResult &&
    $("upgradeResult")
  ){
    $("upgradeResult").textContent=
      "";
  }

}

function renderPets(){
  if(!ui.petGrid || !player) return;

  ui.petGrid.innerHTML="";

  const equipped=
    getOwnerEquippedPets(
      player
    );

  const slotLimit=
    getPetSlotLimit();

  for(
    const [
      id,
      pet
    ] of Object.entries(
      PETS
    )
  ){
    const owned=
      Array.isArray(
        player.ownedPets
      ) &&
      player.ownedPets.includes(
        id
      );

    const selected=
      equipped.includes(
        id
      );

    const canAfford=
      money>=
      pet.cost;

    const card=
      document.createElement(
        "div"
      );

    card.className=
      "card pet-card"+
      (
        selected
          ?
          " selected"
          :
          ""
      );

    const title=
      document.createElement(
        "h3"
      );

    title.textContent=
      (
        selected
          ?
          "✓ "
          :
          ""
      )+
      pet.name;

    const desc=
      document.createElement(
        "p"
      );

    const petStats=[];

    if(pet.damage) petStats.push(`피해 ${pet.damage}`);
    if(pet.rate) petStats.push(`작동 ${pet.rate}/s`);
    if(pet.range) petStats.push(`범위 ${pet.range}`);
    if(pet.heal) petStats.push(`회복 ${pet.heal}`);
    if(pet.pierce) petStats.push(`관통 ${pet.pierce}`);
    if(pet.shield) petStats.push("적탄 방어");

    desc.innerHTML=
      `${pet.desc}<br>`+
      `<span class="pet-detail-note">${pet.details || ""}</span>`+
      (
        petStats.length
          ?
          `<br><span class="catalog-stat">${petStats.join(" · ")}</span>`
          :
          ""
      );

    const button=
      document.createElement(
        "button"
      );

    button.className=
      owned
        ?
        "btn"
        :
        "btn primary";

    if(
      owned
    ){
      button.textContent=
        selected
          ?
          "장착 해제"
          :
          (
            equipped.length>=
            slotLimit
              ?
              `슬롯 ${equipped.length}/${slotLimit}`
              :
              "장착"
          );

      button.disabled=
        !selected &&
        equipped.length>=
        slotLimit;

      button.onclick=
        () => {

          if(
            !togglePlayerPetSelection(
              player,
              id
            )
          ){
            return;
          }

          notifyMultiplayerLoadoutChanged();
          renderPets();
          renderPetSelect();

        };

    }else{
      button.textContent=
        canAfford
          ?
          `${formatNumber(pet.cost)} 구매`
          :
          `${formatNumber(pet.cost-money)} 부족`;

      button.disabled=
        !canAfford;

      button.onclick=
        () => {

          spendSharedRunMoney(
            pet.cost,
            `pet:${id}`,
            () => {

              playSfx(
                "buy"
              );

              if(
                !Array.isArray(
                  player.ownedPets
                )
              ){
                player.ownedPets=[
                  "drone"
                ];
              }

              if(
                !player.ownedPets.includes(
                  id
                )
              ){
                player.ownedPets.push(
                  id
                );
              }

              /*
                돈만 파티 공용이고 펫 보유/장착은 이 플레이어 개인 상태다.
              */
              if(
                getOwnerEquippedPets(
                  player
                ).length<
                getPetSlotLimit()
              ){
                togglePlayerPetSelection(
                  player,
                  id
                );
              }

              notifyMultiplayerLoadoutChanged();

              syncShopEconomyUI(
                {
                  clearUpgradeResult:true
                }
              );

              renderPetSelect();

            },
            message => {
              showMessage(
                "구매 실패",
                message ||
                  "공용 돈이 부족합니다."
              );
            }
          );

        };
    }

    card.append(
      title,
      desc,
      button
    );

    ui.petGrid.append(
      card
    );
  }
}

function canFuse(recipe){
  if(!player) return false;
  if(player.weaponSlots.includes(recipe.id)) return false;
  if(!recipe.requires.every(id=>player.weaponSlots.includes(id))) return false;

  if(!recipe.color) return true;

  const colorReady=recipe.requires.some(
    id=>player.weaponColors[id]===recipe.color
  );
  return colorReady && money>=recipe.cost;
}

function renderFusions(){
  if(!ui.fusionGrid || !player) return;
  ui.fusionGrid.innerHTML="";

  for(const recipe of FUSIONS){
    const ready=canFuse(recipe);
    const ownsResult=player.weaponSlots.includes(recipe.id);
    const card=document.createElement("div");
    card.className="card fusion-card"+(ready?" ready":"");

    const title=document.createElement("h3");
    title.textContent=recipe.name;

    const desc=document.createElement("p");
    const missingWeapons=recipe.requires.filter(id=>!player.weaponSlots.includes(id));
    const colorName=COLORS.find(item=>item.type===recipe.color)?.name || "없음";
    const colorReady=!recipe.color || recipe.requires.some(id=>player.weaponColors[id]===recipe.color);
    const requiredNames=recipe.requires.map(id=>WEAPONS[id]?.name || id).join(" + ");

    desc.innerHTML=
      `${recipe.desc}<br>`+
      `<span class="catalog-stat">합체 비용: ₩${formatNumber(recipe.cost)} · 필요 무기: ${requiredNames} · 필요 색상: ${colorName}</span><br>`+
      `<span class="pet-detail-note">${ownsResult?"이미 보유":missingWeapons.length?`없는 무기: ${missingWeapons.map(id=>WEAPONS[id]?.name||id).join(", ")}`:"무기 조건 충족"} · ${colorReady?"색상 조건 충족":`${colorName} 색상을 재료 무기 중 하나에 장착해야 함`} · ${money>=recipe.cost?"비용 준비 완료":`₩${formatNumber(recipe.cost-money)} 부족`}</span>`;

    const button=document.createElement("button");
    button.className="btn gold-btn";
    button.textContent=ready?`₩${formatNumber(recipe.cost)} 합체`:ownsResult?"보유 중":"조건 미충족";
    button.disabled=!ready;
    button.onclick=()=>fuseWeapon(recipe);

    card.append(title,desc,button);
    ui.fusionGrid.append(card);
  }
}

function fuseWeapon(recipe){
  if(!canFuse(recipe)) return;

  spendSharedRunMoney(
    recipe.cost,
    `fusion:${player.id}:${recipe.id}`,
    () => completeFuseWeapon(recipe),
    message => showMessage("합체 실패",message||"합체 비용이 부족합니다.")
  );
}

function completeFuseWeapon(recipe){
  if(!player || player.weaponSlots.includes(recipe.id)) return;
  if(!recipe.requires.every(id=>player.weaponSlots.includes(id))) return;
  if(recipe.color && !recipe.requires.some(id=>player.weaponColors[id]===recipe.color)) return;

  const indices=recipe.requires
    .map(id=>player.weaponSlots.indexOf(id))
    .filter(i=>i>=0)
    .sort((a,b)=>b-a);

  const insertAt=Math.min(...indices);

  for(const index of indices){
    player.weaponSlots.splice(index,1);
  }

  player.weaponSlots.splice(insertAt,0,recipe.id);
  player.activeSlot=Math.max(0,player.weaponSlots.indexOf(recipe.id));

  if(!Number.isFinite(player.weaponLevels[recipe.id])){
    player.weaponLevels[recipe.id]=0;
  }

  player.weaponColors[recipe.id]=recipe.color || player.weaponColors[recipe.requires[0]] || "power";

  playSfx("fusion");
  showMessage("무기 합체 완료",recipe.name);
  notifyMultiplayerLoadoutChanged();
  syncShopEconomyUI({
    clearUpgradeResult:true
  });
  renderColors();
  renderFusions();
}

function renderMelee(){
  if(!ui.meleeGrid || !player) return;
  ui.meleeGrid.innerHTML="";

  for(const [id,item] of Object.entries(MELEE_WEAPONS)){
    const owned=Array.isArray(player.ownedMelee) && player.ownedMelee.includes(id);
    const selected=player.meleeWeapon===id;
    const canAfford=money>=item.cost;

    const card=document.createElement("div");
    card.className="card";

    const title=document.createElement("h3");
    title.textContent=(selected?"✓ ":"")+item.name;

    const desc=document.createElement("p");
    desc.innerHTML=`${item.desc}<br><span class="catalog-stat">피해 ${item.damage} · 사거리 ${item.range} · 재사용 ${item.cooldown.toFixed(2)}초 · F키 사용</span>`;

    const button=document.createElement("button");
    button.className=owned?"btn":"btn primary";

    if(owned){
      button.textContent=selected?"장착 중":"장착";
      button.disabled=selected;
      button.onclick=()=>{
        player.meleeWeapon=id;
        notifyMultiplayerLoadoutChanged();
        renderMelee();
      };
    }else{
      button.textContent=canAfford?`${formatNumber(item.cost)} 구매`:`${formatNumber(item.cost-money)} 부족`;
      button.disabled=!canAfford;
      button.onclick=()=>{
        spendSharedRunMoney(
          item.cost,
          `melee:${id}`,
          () => {
            if(!Array.isArray(player.ownedMelee)) player.ownedMelee=["wornSword"];
            if(!player.ownedMelee.includes(id)) player.ownedMelee.push(id);
            player.meleeWeapon=id;
            notifyMultiplayerLoadoutChanged();
            syncShopEconomyUI({
              clearUpgradeResult:true
            });
          },
          message=>{
            showMessage("구매 실패",message||"공용 돈이 부족합니다.");
          }
        );
      };
    }

    card.append(title,desc,button);
    ui.meleeGrid.append(card);
  }
}

function openShop(){

  if(ui.shopMoney){
    ui.shopMoney.textContent =
      formatNumber(money);
  }

  renderRoutes();

  syncShopEconomyUI({
    clearUpgradeResult:true
  });

  renderColors();

  $("healNotice").style.display=
    wave%
    5===
    0
      ?
      "block"
      :
      "none";

  showOverlay(
    ui.shop
  );

}

function renderRoutes(){

  const grid=
    $("routeGrid");

  grid.innerHTML=
    "";

  const ids=
    Object.keys(
      ROUTES
    );

  const choices=[];

  while(
    choices.length<
    3
  ){

    const id=
      ids[
        Math.floor(
          runRandom()*
          ids.length
        )
      ];

    if(
      !choices.includes(
        id
      )
    ){

      choices.push(
        id
      );

    }

  }

  if(
    !choices.includes(
      selectedRoute
    )
  ){

    selectedRoute=
      choices[0];

  }

  for(
    const id
    of choices
  ){

    const route=
      ROUTES[id];

    const card=
      document.createElement(
        "div"
      );

    card.className=
      "card";

    const title=
      document.createElement(
        "h3"
      );

    title.textContent=
      (
        selectedRoute===
        id
          ?
          "✓ "
          :
          ""
      )+
      route.name;

    const description=
      document.createElement(
        "p"
      );

    description.textContent=
      route.desc;

    const button=
      document.createElement(
        "button"
      );

    button.className=
      "btn";

    button.textContent=
      "선택";

    button.onclick=
      () => {

        selectedRoute=
          id;

        renderRoutes();

      };

    card.append(
      title,
      description,
      button
    );

    grid.append(
      card
    );

  }

}

function renderWeapons(){

  const grid=$("weaponGrid");
  grid.innerHTML="";

  if(ui.shopMoney){
    ui.shopMoney.textContent=formatNumber(money);
  }

  for(const [id,weapon] of Object.entries(WEAPONS)){

    if(weapon.admin) continue;
    if(weapon.fusion && !player.weaponSlots.includes(id)) continue;

    const owned=player.weaponSlots.includes(id);
    const equipped=getWeaponId()===id;
    const canAfford=money>=weapon.cost;
    const evolved=Boolean(player.unlockedEvolutions?.[id]);

    const card=document.createElement("div");
    card.className="card";

    const title=document.createElement("h3");
    title.textContent=evolved
      ? (EVOLUTION_NAMES[id] || `${weapon.name} EX`)
      : weapon.name;

    /*
      v73: 상점에서는 긴 무기 설명과 세부 스탯을 제거한다.
      모든 설명과 비교 정보는 게임 설명의 무기 표에서 확인한다.
    */
    const status=document.createElement("p");
    status.innerHTML=
      `<b>${weapon.category || "총기"}</b>`+
      `<span class="weapon-price-state ${
        owned ? "owned" : canAfford ? "can-buy" : "cannot-buy"
      }">${
        owned
          ? equipped ? "현재 장착 중" : "보유 중"
          : canAfford
            ? `구매 가능 · ₩${formatNumber(weapon.cost)}`
            : `구매 불가 · ₩${formatNumber(weapon.cost-money)} 부족`
      }</span>`;

    const button=document.createElement("button");
    button.className=owned?"btn":"btn primary";

    if(owned){
      button.textContent=equipped?"장착 중":"장착";
      button.disabled=equipped;
    }else{
      button.textContent=`${formatNumber(weapon.cost)} 구매`;
      button.disabled=!canAfford;
    }

    button.onclick=()=>{

      if(owned){
        player.activeSlot=player.weaponSlots.indexOf(id);
        notifyMultiplayerLoadoutChanged();
        syncShopEconomyUI({clearUpgradeResult:true});
        renderColors();
        return;
      }

      spendSharedRunMoney(
        weapon.cost,
        `weapon:${id}`,
        () => {
          playSfx("buy");
          player.weaponSlots.push(id);
          player.activeSlot=player.weaponSlots.length-1;
          notifyMultiplayerLoadoutChanged();

          showMessage(
            `${weapon.name} 구매 완료`,
            "공용 돈으로 구매했지만 무기 소유와 장착은 나에게만 적용됩니다."
          );

          syncShopEconomyUI({clearUpgradeResult:true});
          renderColors();
        },
        message=>{
          showMessage(
            "돈 부족",
            message ||
              "공용 돈이 부족합니다."
          );
        }
      );
    };

    card.append(title,status,button);
    grid.append(card);
  }
}

function renderUpgrade(){

  const id =
    getWeaponId();

  if(
    id ===
    "rainbow"
  ){

    $("upgradeName").textContent =
      "∞ RAINBOW";

    $("upgradeText").textContent = "";

    $("upgradeButton").textContent =
      "강화 불가";

    $("upgradeButton").disabled =
      true;

    $("evolveButton").style.display =
      "none";

    return;

  }

  const level =
    player.weaponLevels[id] ||
    0;

  const cost =
    420 +
    level *
    360 +
    level * level * 35;

  const max =
    10 +
    save.prestige *
    2;

  const maxed =
    level >=
    max;

  const chance =
    UPGRADE_SUCCESS[
      Math.min(
        level,
        9
      )
    ] *
    100;

  $("upgradeName").textContent =
    `${WEAPONS[id].name} +${level}`;

  $("upgradeText").textContent = "";


  $("upgradeButton").textContent =
    maxed
      ?
      `최대 +${max}`
      :
      `${formatNumber(cost)} 강화`;

  $("upgradeButton").disabled =
    maxed ||
    money <
    cost;

  $("evolveButton").style.display =
    level >=
      5 &&
    !player.unlockedEvolutions?.[id]
      ?
      "inline-block"
      :
      "none";

}

function renderColors(){

  $("colorGrid").innerHTML =
    "";

  const id =
    getWeaponId();

  if(
    id ===
    "rainbow"
  ){

    $("colorGrid").innerHTML =
      "<p>∞ RAINBOW는 폭발을 제외한 색상 효과를 무작위로 발동합니다.</p>";

    return;

  }

  for(
    const color
    of COLORS
  ){

    const button =
      document.createElement(
        "button"
      );

    button.className =
      "color-button";

    if(
      player.weaponColors[id] ===
      color.type
    ){

      button.classList.add(
        "on"
      );

    }

    /*
      이전 버전의 자연스러운 표시 방식:
      색상칩 → 색 이름 → 효과 설명
    */
    button.innerHTML = `
      <i style="background:${color.hex}"></i>
      ${color.name}<br>
      <small>${color.effect}</small>
    `;

    button.onclick =
      () => {

        player.weaponColors[id] =
          color.type;

        notifyMultiplayerLoadoutChanged();
        renderColors();

        /*
          v86:
          합체 조건은 현재 무기 색상을 사용하므로
          색상 선택 직후 같은 상점 턴에서 즉시 다시 계산한다.
        */
        renderFusions();

      };

    $("colorGrid").append(
      button
    );

  }

}

/* =========================================================
   게임 시작
========================================================= */

function startRun(
  mode="normal"
){

  requireNickname();

  state=
    "playing";

  gameMode=
    mode;

  paused=
    false;

  runEnded=
    false;

  /*
    AUTO 랭킹 오판 방지:
    이전 플레이에서 AUTO가 켜진 채 저장되었더라도
    새 게임에서는 항상 OFF로 시작한다.
    실제 플레이 중 사용자가 AUTO를 켠 순간에만
    setAuto()가 runUsedAuto=true로 기록한다.
  */
  autoMode=false;
  save.autoMode=false;
  updateAutoUI();
  persist();

  runUsedAuto=false;
  multiplayer.teamUsedAuto=false;

  runAdminUsed=
    false;

  profileKillsCreditedThisRun=0;
  save.totalRuns=Math.max(0,Math.floor(Number(save.totalRuns)||0))+1;
  save.profileXp=Math.max(0,Number(save.profileXp)||0)+PROFILE_POINTS_PER_RUN*getPrestigeXpMultiplier();
  persist();
  refreshProfileSummary();

  adminInvincible=
    false;

  wave=
    0;

  gameClockMinutes=
    8*60;

  score=
    0;

  const runPrestigeBonuses=
    getPrestigeBonuses();

  money=
    runPrestigeBonuses.startMoney;

  runTime=
    0;

  evolutionCores=
    runPrestigeBonuses.startEvolutionCores;

  currentBoss=
    null;

  currentRoute=
    "safe";

  selectedRoute=
    "safe";

  pendingLevelUps=
    0;

  cleanupTimer=
    0;

  enemies.length=
    0;

  bullets.length=
    0;

  enemyBullets.length=
    0;

  particles.length=
    0;

  floatingTexts.length=
    0;

  objectives.length=
    0;

  players.clear();

  if(
    mode===
    "daily"
  ){

    runRandom=
      seededRandom(
        stringHash(
          new Date()
            .toISOString()
            .slice(
              0,
              10
            )
        )
      );

  }else{

    runRandom=
      seededRandom(
        Date.now()
      );

  }

  player=
    createPlayer(
      save.playerId,
      save.nickname,
      save.selectedJob,
      true
    );

  players.set(
    player.id,
    player
  );

  player.gender=save.gender || "male";

  /*
    v74 전투 로드아웃 초기화:
    무기/강화/색상/진화/합체/펫/근접무기는 매 게임 새로 시작한다.
  */
  player.petIds=[
    "drone"
  ];

  player.petId=
    "drone";

  player.ownedPets=[
    "drone"
  ];

  player.petStates=
    {};

  player.meleeWeapon=
    "wornSword";

  player.ownedMelee=[
    "wornSword"
  ];

  player.unlockedEvolutions={};

  multiplayer.adminPaused=false;
  multiplayer.localLoadoutRevision=0;
  multiplayer.lastLoadoutAck=0;
  player._loadoutRevision=0;

  if(multiplayer.active){
    ensureMultiplayerPlayers();
  }

  hideOverlay(
    ui.menu
  );

  hideOverlay(
    ui.gameOver
  );

  hideOverlay(
    ui.shop
  );

  hideOverlay(
    ui.lobby
  );

  hideOverlay(
    ui.multiMenu
  );

  hideOverlay(
    ui.pauseMenu
  );

  startWave();

}

/* =========================================================
   랭킹
========================================================= */

let rankingSyncInFlight=false;
let rankingSyncPending=false;
let lastRankingSyncError="";

function rankingSkipMessage(){

  if(gameMode==="multi"){
    return "멀티플레이는 현재 온라인 랭킹에서 제외됩니다.";
  }

  /*
    관리자 테스트 기록은 별도의 고정 랭킹 ID로 저장한다.
    따라서 관리자 모드를 사용한 판은 AUTO를 사용했더라도
    일반 사용자 랭킹과 분리된 테스트 기록으로 등록할 수 있다.
  */
  if(runUsedAuto && !runAdminUsed){
    return "AUTO 사용으로 랭킹 제외";
  }

  return "";
}


async function syncRankingNicknameChange(previousNickname,newNickname){
  if(!previousNickname||previousNickname===newNickname||!isValidUuid(save.playerId)) return;

  const body={action:"rename",playerId:save.playerId,nickname:newNickname};

  try{
    const response=await rankingFetch(RANKINGS_URL,{
      method:"POST",
      headers:{"Content-Type":"application/json",apikey:SUPABASE_PUBLISHABLE_KEY},
      body:JSON.stringify(body),
      cache:"no-store"
    });

    const data=await readRankingResponse(response);
    if(response.ok&&data?.ok!==false) return;
    throw new Error(rankingErrorMessage(data,response));
  }catch(edgeError){
    if(currentAccountUser&&sbClient){
      const {error}=await sbClient.from("rankings").update({nickname:newNickname}).eq("player_id",currentAccountUser.id);
      if(!error) return;
    }
    console.warn("랭킹 닉네임 동기화 지연",edgeError);
  }
}

function rankingDailyDateKey(preferRunDate=false){
  if(
    preferRunDate &&
    gameMode==="daily" &&
    typeof v56State!=="undefined" &&
    v56State?.daily?.dateKey
  ){
    return v56State.daily.dateKey;
  }
  if(typeof v56KstDateKey==="function"){
    return v56KstDateKey();
  }
  const parts=new Intl.DateTimeFormat(
    "en-US",
    {timeZone:"Asia/Seoul",year:"numeric",month:"2-digit",day:"2-digit"}
  ).formatToParts(new Date());
  const map={};
  for(const part of parts){
    if(part.type!=="literal") map[part.type]=part.value;
  }
  return `${map.year}-${map.month}-${map.day}`;
}

function rankingPayload(){

  if(currentAccountUser?.id){
    save.playerId=currentAccountUser.id;
  }else if(!isValidUuid(save.playerId)){
    save.playerId=save.localPlayerId||createId();
    persist({cloud:false});
  }

  const weaponId=getWeaponId();

  const ADMIN_RANKING_PLAYER_ID="00000000-0000-4000-8000-000000000073";
  const ADMIN_RANKING_NICKNAME="관리자(테스터)";

  const adminRanking=Boolean(runAdminUsed);

  return{
    playerId:adminRanking
      ? ADMIN_RANKING_PLAYER_ID
      : save.playerId,

    nickname:adminRanking
      ? ADMIN_RANKING_NICKNAME
      : save.nickname,

    score:Math.max(0,Math.floor(score||0)),
    wave:Math.max(1,Math.floor(wave||1)),
    kills:Math.max(0,Math.floor(player?.kills||0)),
    job:JOBS[player?.job||"soldier"]?.name||"군인",
    weapon:WEAPONS[weaponId]?.name||"권총",
    prestige:Math.max(0,Math.floor(save.prestige||0)),
    mode:gameMode==="daily"?"daily":"normal",
    dailyDate:gameMode==="daily"?rankingDailyDateKey(true):null,
    durationMs:Math.max(0,Math.floor(runTime*1000)),

    /*
      관리자 판은 관리자 전용 테스트 ID로만 동기화된다.
      일반 판은 기존 계정 ID와 닉네임을 그대로 사용한다.
    */
    autoUsed:false
  };
}

async function readRankingResponse(response){

  const text=await response.text();

  if(!text){
    return{};
  }

  try{
    return JSON.parse(text);
  }catch(error){
    return{
      message:text
    };
  }

}

function rankingErrorMessage(data,response){

  if(typeof data==="string" && data.trim()){
    return data.trim();
  }

  if(data && typeof data==="object"){
    const values=[
      data.error,
      data.message,
      data.details,
      data.hint
    ]
      .filter(value=>typeof value==="string" && value.trim())
      .map(value=>value.trim());

    if(values.length){
      return [...new Set(values)].join(" · ");
    }
  }

  return `랭킹 서버 오류 HTTP ${response.status}`;

}


async function rankingFetch(url,options={}){
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),12000);

  try{
    return await fetch(url,{
      ...options,
      signal:controller.signal
    });
  }catch(error){
    if(error?.name==="AbortError"){
      throw new Error("랭킹 서버 응답 시간이 12초를 초과했습니다. Edge Function 배포 상태와 네트워크를 확인하세요.");
    }

    if(error?.message==="Failed to fetch"){
      throw new Error("랭킹 서버에 연결하지 못했습니다. 모바일 네트워크/DNS, rankings Edge Function 배포 상태, CORS OPTIONS 응답, Publishable Key 방식에서 Verify JWT 비활성화 여부를 확인하세요.");
    }

    throw error;
  }finally{
    clearTimeout(timeout);
  }
}

function rankingConfigurationStatus(){

  const issues=[];

  if(
    !SUPABASE_URL ||
    !/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(SUPABASE_URL)
  ){
    issues.push("Supabase URL 형식");
  }

  if(
    !SUPABASE_PUBLISHABLE_KEY ||
    !SUPABASE_PUBLISHABLE_KEY.startsWith("sb_publishable_")
  ){
    issues.push("Publishable Key 형식");
  }

  return{
    ok:issues.length===0,
    issues
  };

}

async function submitRanking(options={}){

  const skip=rankingSkipMessage();

  if(skip){
    return{
      ok:false,
      skipped:true,
      message:skip
    };
  }

  const payload=rankingPayload();

  if(!payload.nickname || payload.nickname.length<2){
    throw new Error("랭킹 등록 실패 · 닉네임을 먼저 저장하세요.");
  }

  const config=
    rankingConfigurationStatus();

  if(!config.ok){
    throw new Error(
      `랭킹 등록 실패 · ${config.issues.join(", ")}를 확인하세요.`
    );
  }

  let lastError=null;

  for(let attempt=0;attempt<2;attempt++){

    try{

      const response=await rankingFetch(
        RANKINGS_URL,
        {
          method:"POST",
          headers:{
            "Content-Type":"application/json",
            "Accept":"application/json",
            apikey:SUPABASE_PUBLISHABLE_KEY
          },
          body:JSON.stringify(payload),
          cache:"no-store",
          keepalive:Boolean(options.keepalive)
        }
      );

      const data=await readRankingResponse(response);

      if(!response.ok){
        throw new Error(
          rankingErrorMessage(data,response)
        );
      }

      lastRankingSyncError="";

      return{
        ok:true,
        ...(
          data && typeof data==="object"
            ? data
            : {}
        ),
        message:
          data?.message ||
          "랭킹 기록 동기화 완료"
      };

    }catch(error){

      lastError=error;

      if(attempt===0){
        await new Promise(resolve=>setTimeout(resolve,350));
      }

    }

  }

  lastRankingSyncError=
    lastError?.message ||
    "랭킹 등록 실패";

  throw lastError || new Error(lastRankingSyncError);

}

function queueRankingSync(){

  if(rankingSkipMessage()){
    return;
  }

  if(rankingSyncInFlight){
    rankingSyncPending=true;
    return;
  }

  rankingSyncInFlight=true;

  submitRanking({silent:true})
    .catch(error=>{
      console.warn("랭킹 자동 동기화 실패",error);
    })
    .finally(()=>{

      rankingSyncInFlight=false;

      if(rankingSyncPending){
        rankingSyncPending=false;
        queueRankingSync();
      }

    });

}

async function loadRankings(mode){

  const config=
    rankingConfigurationStatus();

  if(!config.ok){
    ui.rankingList.textContent=
      `랭킹 설정 오류: ${config.issues.join(", ")}`;
    return;
  }

  ui.rankingList.textContent=
    "불러오는 중...";

  try{

    const dailyDateQuery=
      mode==="daily"
        ? `&dailyDate=${encodeURIComponent(rankingDailyDateKey())}`
        : "";

    const response=await rankingFetch(
      `${mode==="daily"?DAILY_RANKINGS_URL:RANKINGS_URL}?mode=${encodeURIComponent(mode)}${dailyDateQuery}&limit=7&_=${Date.now()}`,
      {
        method:"GET",
        headers:{
          "Accept":"application/json",
          apikey:SUPABASE_PUBLISHABLE_KEY
        },
        cache:"no-store"
      }
    );

    const data=await readRankingResponse(response);

    if(!response.ok){
      throw new Error(
        rankingErrorMessage(data,response)
      );
    }

    const rankings=
      Array.isArray(data?.rankings)
        ? data.rankings
        : Array.isArray(data?.data)
          ? data.data
          : Array.isArray(data)
            ? data
            : [];

    ui.rankingList.innerHTML="";

    if(mode==="daily"){
      const boardDate=document.createElement("p");
      boardDate.id="dailyRankingDate";
      boardDate.textContent=`${rankingDailyDateKey()} 일일 랭킹 · 한국 시간 자정에 새로 시작합니다.`;
      ui.rankingList.append(boardDate);
    }

    const header=document.createElement("div");
    header.className="rank-row";

    for(const text of ["#","닉네임","점수","웨이브","직업"]){
      const cell=document.createElement("b");
      cell.textContent=text;
      header.append(cell);
    }

    ui.rankingList.append(header);

    if(rankings.length===0){
      const empty=document.createElement("p");
      empty.textContent=mode==="daily"
        ? "오늘은 아직 기록이 없습니다. 일일 도전에서 첫 기록을 남겨 보세요."
        : "아직 등록된 랭킹 기록이 없습니다.";
      ui.rankingList.append(empty);
      return;
    }

    rankings
      .slice(0,7)
      .forEach((rank,index)=>{

        const row=document.createElement("div");
        row.className="rank-row";

        const values=[
          index+1,
          rank.nickname||"SURVIVOR",
          formatNumber(rank.score||0),
          rank.wave||1,
          rank.job||"-"
        ];

        for(const value of values){
          const cell=document.createElement("span");
          cell.textContent=String(value);
          row.append(cell);
        }

        ui.rankingList.append(row);

      });

  }catch(error){

    const message =
      error?.message ||
      "알 수 없는 랭킹 연결 오류";

    ui.rankingList.textContent=
      `랭킹 불러오기 실패: ${message}`;

  }

}


/* =========================================================
   환생 / 전체 초기화
========================================================= */

async function performPrestige(){
  const profile=getProfileStats();
  const req=prestigeRequirements();

  if(profile.level<req.level){
    showMessage("환생 조건 부족",`플레이어 레벨 ${req.level} 필요 · 현재 ${profile.level}`);
    return false;
  }

  const currentBonuses=
    getPrestigeBonuses();

  const nextBonuses=
    getPrestigeBonuses(
      {
        prestige:
          save.prestige+
          1
      }
    );

  const accepted=confirm(
    `환생하시겠습니까?\n\n`+
    `조건: 프로필 레벨 50\n`+
    `현재 환생: ${save.prestige}회 → ${save.prestige+1}회\n\n`+
    `다음 환생 영구 보너스\n`+
    `• 경험치 ×${nextBonuses.xpMultiplier.toFixed(2)}\n`+
    `• 최대 체력 +${Math.round((nextBonuses.maxHpMultiplier-1)*100)}%\n`+
    `• 공격력 +${Math.round((nextBonuses.damageMultiplier-1)*100)}%\n`+
    `• 이동 속도 +${Math.round((nextBonuses.speedMultiplier-1)*100)}%\n`+
    `• 시작 돈 ${formatNumber(nextBonuses.startMoney)}\n`+
    `• 시작 보호막 +${nextBonuses.startShield}\n`+
    `• 프리즘 보상 ×${nextBonuses.prismMultiplier.toFixed(2)}\n`+
    `• 강화 성공률 +${Math.round(nextBonuses.upgradeBonus*100)}%p\n`+
    `• 시작 진화 프리즘 ${nextBonuses.startEvolutionCores}개\n`+
    `• 동시 장착 펫 ${nextBonuses.petSlots}마리\n\n`+
    `프로필 레벨 진행도는 1레벨부터 다시 시작하지만 누적 킬·플레이 횟수·최고 기록·해금 직업과 영구 재화는 유지됩니다. 무기, 강화, 색상, 진화·합체, 펫, 근접무기는 원래부터 매 판 초기화되는 전투 장비이므로 환생 전후와 관계없이 다음 게임에 이어지지 않습니다.`
  );

  if(!accepted) return false;

  save.prestige=Math.max(0,Math.floor(Number(save.prestige)||0))+1;
  save.profileXp=0;

  persist();
  refreshProfileSummary();
  renderJobs();

  const completedBonuses=
    getPrestigeBonuses();

  renderPetSelect();

  showMessage(
    `환생 ★${save.prestige} 완료`,
    `경험치 ×${completedBonuses.xpMultiplier.toFixed(2)} · 펫 ${completedBonuses.petSlots}칸 · 프리즘 ×${completedBonuses.prismMultiplier.toFixed(2)}`,
    2.4
  );
  return true;
}

function openResetDataDialog(){
  requireNickname();
  ui.resetExpectedNickname.textContent=save.nickname;
  ui.resetNicknameInput.value="";
  ui.resetMatchText.textContent="닉네임이 일치하면 초기화 버튼이 활성화됩니다.";
  $("resetConfirmButton").disabled=true;
  showOverlay(ui.resetDataOverlay);
  setTimeout(()=>ui.resetNicknameInput.focus(),40);
}

function updateResetMatchState(){
  const typed=String(ui.resetNicknameInput.value||"").trim();
  const matched=typed===save.nickname;
  $("resetConfirmButton").disabled=!matched;
  ui.resetMatchText.textContent=matched
    ? "닉네임이 일치합니다. 초기화 버튼을 누르면 되돌릴 수 없습니다."
    : "현재 닉네임을 정확히 입력하세요.";
  ui.resetMatchText.style.color=matched?"#80efaa":"#9fb4bd";
}

async function performFullReset(){
  const typed=String(ui.resetNicknameInput.value||"").trim();
  if(typed!==save.nickname){updateResetMatchState();return;}

  const preserveLocalPlayerId=save.localPlayerId;
  const accountId=currentAccountUser?.id||null;
  const fresh=JSON.parse(JSON.stringify(defaultSave));
  fresh.localPlayerId=isValidUuid(preserveLocalPlayerId)?preserveLocalPlayerId:createId();
  fresh.playerId=accountId||fresh.localPlayerId;

  for(const key of Object.keys(save)) delete save[key];
  Object.assign(save,fresh);

  hideOverlay(ui.resetDataOverlay);
  ui.nicknameInput.value="";
  ui.nicknameHud.textContent="SURVIVOR";
  ui.nicknameStatus.textContent="모든 진행 데이터가 초기화되었습니다. 새 닉네임을 설정하세요.";

  applyGraphicsMode("normal");
  syncAudioSettingsUI();
  renderPetSelect();
  renderJobs();
  refreshProfileSummary();
  updateAutoUI();

  persist({cloud:false});

  if(currentAccountUser){
    cloudSyncReady=true;
    await syncCloudProfile({throwIfOffline:true});
  }

  showMessage("전체 초기화 완료","환생과 영구 진행도까지 처음 상태로 돌아갔습니다.");
}

/* =========================================================
   게임 종료
========================================================= */

async function finishRun(){

  if(
    runEnded
  ){

    return;

  }

  runEnded=
    true;

  syncPersistentRunKills({persistNow:true});

  state=
    "gameOver";

  input.firing=
    false;

  save.bestWave=
    Math.max(
      save.bestWave,
      wave
    );

  save.bestScore=
    Math.max(
      save.bestScore,
      score
    );

  /*
    기존 프리즘 공식 유지.
  */

  const baseEarned=
    Math.max(
      1,
      Math.floor(
        (
          wave-
          1
        )/
        3
      )+
      Math.floor(
        score/
        5000
      )
    );

  const earned=
    Math.max(
      1,
      Math.floor(
        baseEarned*
        getPrestigeBonuses().prismMultiplier
      )
    );

  save.prism +=
    earned;

  persist();
  refreshProfileSummary();

  ui.resultGrid.innerHTML=
    "";

  const values=[

    [
      "점수",
      formatNumber(
        score
      )
    ],

    [
      "웨이브",
      wave
    ],

    [
      "처치",
      player?.kills ||
      0
    ],

    [
      "프리즘",
      `+${earned}`
    ]

  ];

  for(
    const [
      label,
      value
    ]
    of values
  ){

    const card=
      document.createElement(
        "div"
      );

    card.className=
      "result";

    const span=
      document.createElement(
        "span"
      );

    span.textContent=
      label;

    const strong=
      document.createElement(
        "b"
      );

    strong.textContent=
      value;

    card.append(
      span,
      strong
    );

    ui.resultGrid.append(
      card
    );

  }

  $("prestigeButton")
    .classList
    .toggle(
      "hidden",
      !canPrestige()
    );

  showOverlay(
    ui.gameOver
  );

  ui.rankingResult.textContent=
    "랭킹 확인 중...";

  try{

    const result=
      await submitRanking();

    ui.rankingResult.textContent=
      result.message ||
      "랭킹 등록 완료";

  }catch(
    error
  ){

    ui.rankingResult.textContent=
      `랭킹 오류: ${error.message}`;

  }

}

/* =========================================================
   업데이트
========================================================= */

function updateParticles(
  dt
){

  for(
    let i=
      particles.length-
      1;
    i>=0;
    i--
  ){

    const particle=
      particles[i];

    particle.life -=
      dt;

    if(
      typeof particle.vx===
      "number"
    ){

      particle.x +=
        particle.vx*
        dt;

      particle.y +=
        particle.vy*
        dt;

    }

    if(particle.type==="smoke"){
      particle.size=(particle.size||4)+(particle.grow||12)*dt;
      particle.vx*=Math.pow(.2,dt);
      particle.vy*=Math.pow(.4,dt);
    }

    if(particle.type==="flame"){
      particle.vx*=Math.pow(.5,dt);
      particle.size=Math.max(.5,(particle.size||5)-dt*3);
    }

    if(particle.type==="ember"){
      particle.vx*=Math.pow(.72,dt);
      particle.vy-=18*dt;
      particle.size=Math.max(.3,(particle.size||2)-dt*.65);
    }

    if(particle.type==="debris"){
      particle.vy+=(particle.gravity||180)*dt;
      particle.rotation=(particle.rotation||0)+(particle.spin||0)*dt;
    }

    if(
      particle.life<=
      0
    ){

      particles.splice(
        i,
        1
      );

    }

  }

  for(
    let i=
      floatingTexts.length-
      1;
    i>=0;
    i--
  ){

    floatingTexts[i].life -=
      dt;

    if(
      floatingTexts[i].life<=
      0
    ){

      floatingTexts.splice(
        i,
        1
      );

    }

  }

}

function updateMultiplayerConnection(
  dt
){

  if(
    !multiplayer.active
  ){
    return;
  }

  multiplayer.heartbeatTimer-=dt;
  multiplayer.pingTimer-=dt;

  /*
    방 heartbeat는 전투 중에만 보내면 안 된다.
    로비/상점/일시정지에서도 방이 살아 있도록 계속 갱신한다.
  */
  if(
    multiplayer.heartbeatTimer<=0
  ){
    multiplayer.heartbeatTimer=
      MULTI_HEARTBEAT_INTERVAL;

    roomHeartbeat();
  }

  if(
    multiplayer.pingTimer<=0
  ){
    multiplayer.pingTimer=
      MULTI_PING_INTERVAL;

    sendMultiplayerPing();
  }

  /*
    입력은 클라이언트만 전송한다.
    호스트의 로컬 입력은 이미 호스트가 직접 시뮬레이션하므로
    자기 자신에게 Broadcast할 이유가 없다.
  */
  if(
    state==="playing" &&
    !paused &&
    !multiplayer.isHost
  ){
    multiplayer.inputTimer-=dt;

    const inputActive=
      Math.abs(input.moveX)>.02 ||
      Math.abs(input.moveY)>.02 ||
      input.firing ||
      autoMode;

    const syncProfile=
      getMultiplayerSyncProfile();

    const inputInterval=
      inputActive
        ?
        syncProfile.inputActive
        :
        syncProfile.inputIdle;

    if(
      multiplayer.inputTimer<=0
    ){
      multiplayer.inputTimer=
        inputInterval;

      sendMultiplayerInput(false);
    }
  }

  const now=
    performance.now();

  /*
    연결이 20초 이상 안정적으로 유지된 뒤에만
    재접속 횟수를 초기화한다.
    연결 직후 다시 끊기는 상황에서 0.5초 단위 재접속 폭주가
    반복되는 것을 막는다.
  */
  if(
    multiplayer.connectedAt &&
    now-multiplayer.connectedAt>20000 &&
    multiplayer.connectionState==="안정"
  ){
    multiplayer.reconnectAttempts=0;
  }

  if(
    multiplayer.isHost ||
    multiplayer.reconnecting
  ){
    return;
  }

  /*
    전투 중 호스트 스냅샷이 장시간 끊겼거나,
    어떤 멀티 패킷도 오랫동안 들어오지 않으면 복구를 시도한다.
    상점에서는 스냅샷이 멈추므로 packet/ping 기준만 사용한다.
  */
  if(
    state==="playing" &&
    !multiplayer.adminPaused &&
    multiplayer.lastSnapshotAt &&
    now-multiplayer.lastSnapshotAt>
      MULTI_SNAPSHOT_TIMEOUT
  ){
    if(
      now-
      multiplayer.lastSnapshotTimeoutCheckAt>
        5000
    ){
      multiplayer.lastSnapshotTimeoutCheckAt=
        now;

      multiplayer.snapshotTimeoutStrikes++;

      if(
        multiplayer.snapshotTimeoutStrikes>=2
      ){
        scheduleRealtimeReconnect(
          "호스트 스냅샷 연속 미수신"
        );

        return;
      }
    }
  }else{
    multiplayer.snapshotTimeoutStrikes=
      0;
  }

  if(
    multiplayer.lastPacketAt &&
    now-multiplayer.lastPacketAt>
      MULTI_PACKET_TIMEOUT
  ){
    if(
      now-
      multiplayer.lastPacketTimeoutCheckAt>
        5000
    ){
      multiplayer.lastPacketTimeoutCheckAt=
        now;

      multiplayer.packetTimeoutStrikes++;

      if(
        multiplayer.packetTimeoutStrikes>=2
      ){
        scheduleRealtimeReconnect(
          "멀티 패킷 연속 미수신"
        );
      }
    }
  }else{
    multiplayer.packetTimeoutStrikes=
      0;
  }

}

function update(
  dt
){

  updateRain(dt);
  updateParticles(dt);

  /*
    게임이 상점/로비/일시정지 상태여도
    Realtime 연결 유지 로직은 계속 실행한다.
  */
  updateMultiplayerConnection(dt);

  if(state!=="playing" || paused){
    return;
  }

  runTime+=dt;
  updateVirtualTime(dt);

  if(!multiplayer.active || multiplayer.isHost){
    for(const member of players.values()){
      updatePlayer(member,dt);
    }

    spawnTimer-=dt;

    if(spawnRemaining>0 && spawnTimer<=0 && enemies.length<getActiveEnemyCap()){
      spawnEnemy();
      spawnRemaining--;
      spawnTimer=eliteWave?.40:.60;
    }

    for(const enemy of enemies){
      updateEnemy(enemy,dt);
    }

    rebuildEnemySpatialGrid();
    updateBullets(dt);

    cleanupTimer-=dt;
    if(cleanupTimer<=0){
      cleanupTimer=.5;
      for(let i=enemies.length-1;i>=0;i--){
        if(enemies[i].dead) enemies.splice(i,1);
      }
    }

    if(missionComplete()){
      completeWave();
    }

    if(multiplayer.active){
      multiplayer.snapshotTimer-=dt;
      multiplayer.fullSnapshotTimer-=dt;
      multiplayer.projectileSyncTimer-=dt;
      multiplayer.loadoutRosterTimer-=dt;

      const congested=
        multiplayer.latencyMs>180 ||
        multiplayer.jitterMs>75 ||
        multiplayer.sendFailures>=2;

      const syncProfile=
        getMultiplayerSyncProfile();

      const congestionMultiplier=
        congested
          ?
          1.75
          :
          1;

      if(
        multiplayer.snapshotTimer<=0
      ){
        multiplayer.snapshotTimer=
          syncProfile.frame*
          congestionMultiplier;

        sendWorldFrame();
      }

      if(
        multiplayer.projectileSyncTimer<=0
      ){
        multiplayer.projectileSyncTimer=
          syncProfile.projectile*
          congestionMultiplier;

        if(
          multiplayer.sendFailures<
          2 &&
          performance.now()>=
            multiplayer.networkBackoffUntil
        ){
          sendProjectileFrame();
        }
      }

      if(
        multiplayer.fullSnapshotTimer<=0
      ){
        multiplayer.fullSnapshotTimer=
          syncProfile.fullSnapshot*
          congestionMultiplier;

        if(
          multiplayer.sendFailures<
          3 &&
          performance.now()>=
            multiplayer.networkBackoffUntil
        ){
          sendWorldSnapshot();
        }
      }

      if(
        multiplayer.loadoutRosterTimer<=0
      ){
        multiplayer.loadoutRosterTimer=
          syncProfile.loadoutRoster*
          congestionMultiplier;

        if(
          multiplayer.sendFailures<
          3 &&
          performance.now()>=
            multiplayer.networkBackoffUntil
        ){
          sendLoadoutRoster();
        }
      }
    }
  }else{
    // 클라이언트는 로컬 플레이어를 예측하고, 원격 객체는 보간해서 부드럽게 표시한다.
    updatePlayer(player,dt);
    updateClientNetworkVisuals(dt);

  }

  updateHud();

}

/* =========================================================
   HUD
========================================================= */

function updateHud(){

  if(
    !player
  ){

    return;

  }

  if(ui.timeText){
    ui.timeText.textContent=
      formatGameTime();
  }

  ui.network.textContent=
    multiplayer.active
      ? `${multiplayer.isHost ? "HOST" : "CLIENT"} · ${multiplayer.roomCode} · ${multiplayer.members.size || 1}/${MULTIPLAYER_MAX_PLAYERS} · ${multiplayer.connectionState || "연결"} · ${Math.round(multiplayer.latencyMs || 0)}ms`
      : GRAPHICS_MODES[graphicsMode]?.name || "기본 모드";

  ui.wave.textContent=
    wave;

  let aliveEnemyCount=
    0;

  for(
    const enemy
    of enemies
  ){
    if(
      enemy &&
      !enemy.dead
    ){
      aliveEnemyCount++;
    }
  }

  ui.enemies.textContent=
    aliveEnemyCount+
    spawnRemaining;

  ui.score.textContent=
    formatNumber(
      score
    );

  ui.money.textContent=
    formatNumber(
      money
    );

  ui.level.textContent=
    player.level;

  ui.ult.textContent=
    `${Math.floor(player.ultimate)}%`;

  ui.mobileUlt.textContent=
    `${Math.floor(player.ultimate)}%`;

  ui.hp.textContent=
    `${Math.ceil(Math.max(0,player.hp))} / ${Math.ceil(player.maxHp)}`;

  ui.hpFill.style.width=
    `${clamp(
      player.hp/
      player.maxHp*
      100,
      0,
      100
    )}%`;

  ui.xpFill.style.width=
    `${clamp(
      player.xp/
      player.nextXp*
      100,
      0,
      100
    )}%`;

  const weaponId=
    getWeaponId();

  ui.weaponName.textContent=
    weaponId===
    "rainbow"
      ?
      "∞ RAINBOW"
      :
      WEAPONS[
        weaponId
      ].name;

  ui.weaponInfo.textContent=
    weaponId===
    "rainbow"
      ?
      "ADMIN · SAFE MODE"
      :
      `+${player.weaponLevels[weaponId] || 0}`;

  ui.missionName.textContent=
    MISSION_NAMES[
      mission.type
    ];

  ui.missionText.textContent=
    `남은 감염자 ${
      aliveEnemyCount+
      spawnRemaining
    }`;

  currentBoss=
    enemies.find(
      enemy =>
        enemy.boss &&
        !enemy.dead
    ) ||
    null;

  if(
    currentBoss
  ){

    ui.bossHud.style.display=
      "block";

    ui.bossName.textContent=
      `${currentBoss.name} · PHASE ${currentBoss.phase}`;

    ui.bossFill.style.width=
      `${clamp(
        currentBoss.hp/
        currentBoss.maxHp*
        100,
        0,
        100
      )}%`;

  }else{

    ui.bossHud.style.display=
      "none";

  }

  ui.effects.innerHTML=
    "";

  const effectList=[];

  if(
    runUsedAuto
  ){

    effectList.push(
      "AUTO · 랭킹 제외"
    );

  }

  if(
    runAdminUsed
  ){

    effectList.push(
      "ADMIN · 테스트 랭킹"
    );

  }

  effectList.push(
    `진화 프리즘 ${evolutionCores}`
  );

  for(
    const text
    of effectList
  ){

    const badge=
      document.createElement(
        "span"
      );

    badge.className=
      "effect";

    badge.textContent=
      text;

    ui.effects.append(
      badge
    );

  }

  const ratio=
    player.hp/
    player.maxHp;

  document.body.classList.toggle(
    "near-death",
    ratio<=
    .3
  );

  document.body.classList.toggle(
    "critical-death",
    ratio<=
    .15
  );

}

/* =========================================================
   렌더링
========================================================= */

function drawCity(){

  const mode=
    GRAPHICS_MODES[graphicsMode] ||
    GRAPHICS_MODES.normal;

  const cinematic=mode.style==="cinematic";
  const neonMode=mode.style==="neon";

  if(mode.detail===0){
    ctx.fillStyle="#11171b";
    ctx.fillRect(0,0,WIDTH,HEIGHT);

    const grid=300;
    const ox=-(camera.x%grid);
    const oy=-((camera.y*WORLD_Y_SCALE)%grid);

    ctx.fillStyle="#20282c";
    for(let x=ox-grid;x<WIDTH+grid;x+=grid){
      for(let y=oy-grid;y<HEIGHT+grid;y+=grid){
        ctx.fillRect(x,y,grid-96,grid-78);
      }
    }

    ctx.strokeStyle="rgba(255,255,255,.055)";
    ctx.lineWidth=2;
    ctx.setLineDash([18,24]);
    for(let x=ox+grid-48;x<WIDTH+grid;x+=grid){
      ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,HEIGHT);ctx.stroke();
    }
    for(let y=oy+grid-39;y<HEIGHT+grid;y+=grid){
      ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(WIDTH,y);ctx.stroke();
    }
    ctx.setLineDash([]);
    return;
  }

  const bg=
    mode.detail>=4
      ? ctx.createLinearGradient(0,0,0,HEIGHT)
      : null;

  if(bg){
    if(cinematic){
      bg.addColorStop(0,"#151b1f");
      bg.addColorStop(.55,"#1b2023");
      bg.addColorStop(1,"#0b0f12");
    }else if(neonMode){
      bg.addColorStop(0,"#101b25");
      bg.addColorStop(.55,"#14212a");
      bg.addColorStop(1,"#090f16");
    }else{
      bg.addColorStop(0,"#11191e");
      bg.addColorStop(.55,"#171d21");
      bg.addColorStop(1,"#0d1215");
    }
    ctx.fillStyle=bg;
  }else{
    ctx.fillStyle="#171d21";
  }

  ctx.fillRect(0,0,WIDTH,HEIGHT);

  const size=260;
  const startX=-(camera.x%size);
  const startY=-((camera.y*WORLD_Y_SCALE)%size);
  const pulse=.5+.5*Math.sin(performance.now()*.002);

  for(let x=startX-size,ix=-1;x<WIDTH+size;x+=size,ix++){
    for(let y=startY-size,iy=-1;y<HEIGHT+size;y+=size,iy++){

      const seed=Math.abs(Math.sin((ix+31)*12.9898+(iy+77)*78.233)*43758.5453)%1;

      // 보도와 건물 블록
      ctx.fillStyle=cinematic?"#262b2e":neonMode?"#202c34":"#242b2f";
      ctx.fillRect(x,y,size-88,size-72);

      ctx.fillStyle=cinematic
        ? (seed>.5?"#555b5e":"#484f52")
        : neonMode
          ? (seed>.5?"#405562":"#354852")
          : (seed>.5?"#525b60":"#465157");
      ctx.fillRect(x+12,y+12,size-112,size-96);

      if(mode.detail>=3){
        // 건물 지붕 입체 테두리
        ctx.strokeStyle="rgba(220,235,240,.08)";
        ctx.lineWidth=2;
        ctx.strokeRect(x+16,y+16,size-120,size-104);

        ctx.fillStyle="rgba(10,15,18,.5)";
        ctx.fillRect(x+30,y+28,46,22);
        ctx.fillRect(x+90,y+36,38,18);

        // 환풍기/기계 장치
        ctx.fillStyle="#29343a";
        ctx.beginPath();
        ctx.arc(x+54,y+39,7,0,Math.PI*2);
        ctx.fill();
        ctx.strokeStyle="#718087";
        ctx.lineWidth=1;
        ctx.beginPath();
        ctx.arc(x+54,y+39,4,0,Math.PI*2);
        ctx.stroke();
      }

      // 도로
      ctx.fillStyle="#11171b";
      ctx.fillRect(x+size-88,y,88,size);
      ctx.fillRect(x,y+size-72,size,72);

      if(mode.detail>=2){
        // 차선
        ctx.strokeStyle="rgba(235,220,164,.24)";
        ctx.lineWidth=2;
        ctx.setLineDash([15,18]);
        ctx.beginPath();
        ctx.moveTo(x+size-44,y);
        ctx.lineTo(x+size-44,y+size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x,y+size-36);
        ctx.lineTo(x+size,y+size-36);
        ctx.stroke();
        ctx.setLineDash([]);

        // 맨홀
        ctx.strokeStyle="rgba(130,145,152,.35)";
        ctx.lineWidth=2;
        ctx.beginPath();
        ctx.arc(x+size-44,y+size-36,10,0,Math.PI*2);
        ctx.stroke();
      }

      if(mode.detail>=4){
        // 횡단보도
        ctx.fillStyle="rgba(225,235,238,.18)";
        for(let k=0;k<5;k++){
          ctx.fillRect(x+size-83+k*15,y+size-66,7,26);
        }

        // 창문과 간판: 고급은 네온 중심, 초고퀄리티는 실제 건물 조명 중심
        const neon=seed>.66?"#63dcff":seed>.33?"#ff6cae":"#ffd166";
        const windowColor=cinematic
          ? (seed>.55?"rgba(255,220,160,.16)":"rgba(150,205,225,.12)")
          : `rgba(120,210,235,${.08+seed*.08})`;
        ctx.fillStyle=windowColor;
        for(let wx=0;wx<3;wx++){
          for(let wy=0;wy<2;wy++){
            ctx.fillRect(x+28+wx*38,y+66+wy*30,22,10);
          }
        }

        ctx.save();
        ctx.globalAlpha=cinematic?.20:.32+pulse*.1;
        if(mode.glow){
          ctx.shadowBlur=cinematic?8:18;
          ctx.shadowColor=neon;
        }
        ctx.fillStyle=neonMode?neon:(seed>.5?"#f0d59a":"#91c7d8");
        ctx.fillRect(x+25,y+size-104,seed>.5?72:54,cinematic?3:5);
        ctx.restore();
      }

      if(mode.detail>=5){
        // 빗물 웅덩이/네온 반사
        const px=x+size-76+seed*52;
        const py=y+size-58+seed*24;
        const puddle=ctx.createRadialGradient(px,py,2,px,py,34);
        puddle.addColorStop(0,"rgba(90,160,185,.16)");
        puddle.addColorStop(.5,"rgba(70,110,135,.08)");
        puddle.addColorStop(1,"rgba(30,50,60,0)");
        ctx.fillStyle=puddle;
        ctx.beginPath();
        ctx.ellipse(px,py,42,12,seed*.7,0,Math.PI*2);
        ctx.fill();

        // 작은 주차 차량 실루엣
        if(seed>.44){
          ctx.save();
          ctx.translate(x+size-46,y+42+seed*100);
          ctx.rotate(Math.PI/2);
          ctx.fillStyle=seed>.72?"#324954":"#3d4145";
          ctx.fillRect(-18,-8,36,16);
          ctx.fillStyle="rgba(160,210,225,.18)";
          ctx.fillRect(-8,-6,16,12);
          ctx.restore();
        }
      }

    }
  }

  if(cinematic && mode.detail>=7){
    // 초고퀄리티 전용 화면 공간 광원: 고급 모드와 달리 시네마틱한 공간광과 젖은 노면 반사를 강조한다.
    const t=performance.now()*.00025;
    const lights=[
      [WIDTH*.18+Math.sin(t)*35,HEIGHT*.22,"rgba(70,180,255,.10)"],
      [WIDTH*.78+Math.cos(t*.7)*45,HEIGHT*.36,"rgba(255,80,140,.08)"],
      [WIDTH*.55,HEIGHT*.8,"rgba(255,185,80,.06)"]
    ];

    for(const [lx,ly,color] of lights){
      const g=ctx.createRadialGradient(lx,ly,0,lx,ly,280);
      g.addColorStop(0,color);
      g.addColorStop(1,"rgba(0,0,0,0)");
      ctx.fillStyle=g;
      ctx.fillRect(lx-300,ly-300,600,600);
    }

    // 젖은 아스팔트에 길게 번지는 시네마틱 반사광
    const reflection=ctx.createLinearGradient(0,HEIGHT*.45,0,HEIGHT);
    reflection.addColorStop(0,"rgba(90,150,180,0)");
    reflection.addColorStop(.65,"rgba(90,150,180,.025)");
    reflection.addColorStop(1,"rgba(180,210,220,.055)");
    ctx.fillStyle=reflection;
    ctx.fillRect(0,HEIGHT*.42,WIDTH,HEIGHT*.58);
  }

  if(neonMode && mode.detail>=4){
    // 고급 모드 전용: 초고퀄리티보다 가볍지만 훨씬 강한 사이버펑크 네온 대비
    const neonSweep=ctx.createLinearGradient(0,0,WIDTH,HEIGHT);
    neonSweep.addColorStop(0,"rgba(45,180,255,.035)");
    neonSweep.addColorStop(.5,"rgba(255,70,170,.025)");
    neonSweep.addColorStop(1,"rgba(255,200,80,.03)");
    ctx.fillStyle=neonSweep;
    ctx.fillRect(0,0,WIDTH,HEIGHT);
  }

}


function drawPet(
  owner
){

  if(
    !owner ||
    owner.dead
  ){
    return;
  }

  const petIds=
    getOwnerEquippedPets(
      owner
    );

  if(
    !petIds.length
  ){
    return;
  }

  const original={
    petId:
      owner.petId,

    petX:
      owner.petX,

    petY:
      owner.petY
  };

  const now=
    performance.now()*
    .001;

  const seed=
    (
      stringHash(
        String(
          owner.id ||
          "pet"
        )
      )%
      1000
    )/
    1000*
    Math.PI*
    2;

  for(
    let index=0;
    index<
    petIds.length;
    index++
  ){
    const petId=
      petIds[
        index
      ];

    const state=
      owner.petStates?.[
        petId
      ];

    let petX=
      state?.x;

    let petY=
      state?.y;

    /*
      원격 클라이언트는 모든 펫 위치를 네트워크로 전송받지 않는다.
      플레이어 위치를 기준으로 결정론적인 궤도를 그려
      네트워크 트래픽 없이 여러 펫을 부드럽게 표시한다.
    */
    if(
      !Number.isFinite(
        petX
      ) ||
      !Number.isFinite(
        petY
      )
    ){
      if(
        index===
          0 &&
        Number.isFinite(
          owner.petX
        ) &&
        Number.isFinite(
          owner.petY
        ) &&
        (
          owner.petX!==
            0 ||
          owner.petY!==
            0
        )
      ){
        petX=
          owner.petX;

        petY=
          owner.petY;

      }else{
        const angle=
          now*
          (
            .72+
            index*
            .035
          )+
          seed+
          index*
          Math.PI*
          2/
          Math.max(
            1,
            petIds.length
          );

        const radiusX=
          44+
          (
            index%
            3
          )*
          8;

        const radiusY=
          30+
          (
            index%
            2
          )*
          7;

        petX=
          owner.x+
          Math.cos(
            angle
          )*
          radiusX;

        petY=
          owner.y+
          Math.sin(
            angle
          )*
          radiusY;
      }
    }

    owner.petId=
      petId;

    owner.petX=
      petX;

    owner.petY=
      petY;

    drawSinglePet(
      owner
    );
  }

  owner.petId=
    original.petId;

  owner.petX=
    original.petX;

  owner.petY=
    original.petY;

}

function drawPlayer(
  owner
){

  if(!owner || owner.dead) return;

  const p=project(owner.x,owner.y);
  const mode=GRAPHICS_MODES[graphicsMode] || GRAPHICS_MODES.normal;

  const palette={
    soldier:["#405d49","#283b31"],
    student:["#395f86","#24394d"],
    scientist:["#755c8b","#3e3150"],
    courier:["#8a5c35","#49311f"],
    guard:["#4f5d68","#2b343c"],
    medic:["#e9edf0","#6d8f84"],
    engineer:["#716342","#403823"],
    firefighter:["#8e3f35","#49231f"]
  }[owner.job] || ["#4b6254","#303c42"];

  ctx.save();
  ctx.translate(p.x,p.y);

  if(mode.detail===0){
    ctx.fillStyle=palette[0];
    ctx.beginPath();
    ctx.arc(0,0,owner.radius,0,Math.PI*2);
    ctx.fill();
    ctx.restore();
    drawPet(owner);
    return;
  }

  if(mode.shadows){
    ctx.fillStyle="rgba(0,0,0,.4)";
    ctx.beginPath();
    ctx.ellipse(0,11,20,8,0,0,Math.PI*2);
    ctx.fill();
  }

  if(mode.glow && getWeaponId(owner)==="rainbow"){
    ctx.shadowBlur=20;
    ctx.shadowColor=`hsl(${performance.now()/4%360} 100% 65%)`;
  }

  const stride=Math.sin(performance.now()*.008+owner.id.length)*owner.motion*4;

  // legs
  ctx.strokeStyle="#1f272b";
  ctx.lineWidth=6;
  ctx.beginPath();
  ctx.moveTo(-5,3);ctx.lineTo(-7+stride,18);
  ctx.moveTo(5,3);ctx.lineTo(7-stride,18);
  ctx.stroke();

  // torso/job outfit
  ctx.fillStyle=palette[0];
  ctx.fillRect(-11,-19,22,26);
  ctx.fillStyle=palette[1];
  ctx.fillRect(-8,-15,16,8);

  if(owner.job==="medic"){
    ctx.fillStyle="#ff556b";
    ctx.fillRect(-2,-13,4,12);ctx.fillRect(-6,-9,12,4);
  }else if(owner.job==="engineer"){
    ctx.fillStyle="#ffc85c";
    ctx.fillRect(-9,-17,18,3);
  }else if(owner.job==="firefighter"){
    ctx.fillStyle="#ffd65c";
    ctx.fillRect(-11,-4,22,3);
  }else if(owner.job==="guard"){
    ctx.strokeStyle="#8da1aa";
    ctx.lineWidth=2;
    ctx.strokeRect(-11,-19,22,26);
  }

  // head and gender silhouette
  ctx.fillStyle="#c99572";
  ctx.beginPath();
  ctx.arc(0,-28,8,0,Math.PI*2);
  ctx.fill();

  ctx.fillStyle=owner.gender==="female" ? "#30231f" : "#272622";
  if(owner.gender==="female"){
    ctx.beginPath();ctx.arc(0,-31,9,Math.PI,Math.PI*2);ctx.fill();
    ctx.fillRect(-8,-31,3,12);ctx.fillRect(5,-31,3,12);
  }else{
    ctx.beginPath();ctx.arc(0,-32,8,Math.PI,Math.PI*2);ctx.fill();
  }

  // arms + weapon
  ctx.rotate(owner.angle);
  ctx.strokeStyle="#c99572";
  ctx.lineWidth=5;
  ctx.beginPath();
  ctx.moveTo(7,-11);ctx.lineTo(18,-6);
  ctx.moveTo(5,-3);ctx.lineTo(18,-4);
  ctx.stroke();

  /*
    v67: 장착한 탄환 색상을 총기 외형에도 반영한다.
    멀티에서 다른 플레이어가 어떤 색상 효과를 쓰는지 바로 보인다.
  */
  ctx.fillStyle=
    getWeaponVisualColor(
      owner
    );

  const weaponLength=
    ["sniper","railgun","crossbow","gaussRifle","voidLance","aegisBreaker"].includes(getWeaponId(owner)) ? 58 :
    ["launcher","catastrophe","plasma","grenadeLauncher","hellstorm","infernoCycler"].includes(getWeaponId(owner)) ? 50 :
    42;

  ctx.fillRect(10,-8,weaponLength,7);

  if(owner.meleeFlash>0){
    ctx.strokeStyle=getMeleeVisualColor(owner);
    ctx.lineWidth=5;
    ctx.globalAlpha=clamp(owner.meleeFlash/.15,0,1);
    ctx.beginPath();
    ctx.arc(0,0,(MELEE_WEAPONS[owner.meleeWeapon]?.range||72)*WORLD_Y_SCALE,-.7,.7);
    ctx.stroke();
  }

  ctx.restore();
  drawPet(owner);

}

function drawEnemy(
  enemy
){

  if(enemy.dead) return;

  const mode=GRAPHICS_MODES[graphicsMode] || GRAPHICS_MODES.normal;

  if(mode.detail===0){
    const simple=project(enemy.x,enemy.y);
    ctx.fillStyle=enemy.boss?"#d56687":enemy.color;
    ctx.beginPath();
    ctx.arc(simple.x,simple.y,enemy.boss?26:Math.max(7,enemy.radius*.55),0,Math.PI*2);
    ctx.fill();

    if(enemy.elite){
      ctx.strokeStyle="#ffd166";
      ctx.lineWidth=2;
      ctx.beginPath();
      ctx.arc(simple.x,simple.y,(enemy.boss?26:Math.max(7,enemy.radius*.55))+4,0,Math.PI*2);
      ctx.stroke();
    }
    return;
  }

  const p=project(enemy.x,enemy.y);
  const scale=enemy.boss?1.8:enemy.radius/18;
  const gait=Math.sin(performance.now()*.006+(enemy.gait||0))*2.8;
  const bodyColor=enemy.hitFlash>0?"#fff":enemy.color;

  ctx.save();
  ctx.translate(p.x,p.y);
  ctx.scale(scale,scale);

  if(mode.shadows){
    ctx.fillStyle="rgba(0,0,0,.42)";
    ctx.beginPath();
    ctx.ellipse(0,12,enemy.boss?24:19,enemy.boss?10:7,0,0,Math.PI*2);
    ctx.fill();
  }

  if(enemy.elite && mode.glow){
    ctx.shadowBlur=14;
    ctx.shadowColor="#ffd166";
  }

  // 다리
  ctx.strokeStyle="#2b332f";
  ctx.lineWidth=enemy.type==="tank"?7:5;
  ctx.lineCap="round";
  ctx.beginPath();
  ctx.moveTo(-6,4);ctx.lineTo(-8+gait,20);
  ctx.moveTo(6,4);ctx.lineTo(8-gait,20);
  ctx.stroke();

  // 몸통: 타입별 체형 차이
  ctx.fillStyle=bodyColor;
  if(enemy.type==="tank" || enemy.boss){
    ctx.beginPath();
    ctx.ellipse(0,-6,enemy.boss?18:16,enemy.boss?22:19,0,0,Math.PI*2);
    ctx.fill();
  }else if(enemy.type==="runner"){
    ctx.save();
    ctx.rotate(-.12);
    ctx.fillRect(-9,-19,18,27);
    ctx.restore();
  }else{
    ctx.fillRect(-12,-18,24,28);
  }

  // 찢어진 옷 레이어
  if(mode.detail>=3){
    ctx.fillStyle="rgba(20,25,24,.46)";
    ctx.fillRect(-11,-15,22,6);
    ctx.fillStyle="rgba(95,20,24,.34)";
    ctx.fillRect(-7,-2,8,5);
  }

  // 팔
  ctx.strokeStyle=bodyColor;
  ctx.lineWidth=enemy.type==="tank"?7:5;
  ctx.beginPath();
  if(enemy.type==="charger"){
    ctx.moveTo(-10,-11);ctx.lineTo(-22,-1);
    ctx.moveTo(10,-11);ctx.lineTo(22,-1);
  }else if(enemy.type==="runner"){
    ctx.moveTo(-9,-10);ctx.lineTo(-18,-18+gait);
    ctx.moveTo(9,-10);ctx.lineTo(18,1-gait);
  }else{
    ctx.moveTo(-10,-10);ctx.lineTo(-18,-2+gait);
    ctx.moveTo(10,-10);ctx.lineTo(18,-2-gait);
  }
  ctx.stroke();

  // 머리
  ctx.fillStyle=enemy.hitFlash>0?"#fff":"#78806c";
  ctx.beginPath();
  ctx.arc(0,-27,enemy.boss?10:8,0,Math.PI*2);
  ctx.fill();

  if(mode.detail>=2){
    // 감염된 눈
    ctx.save();
    if(mode.glow){
      ctx.shadowBlur=8;
      ctx.shadowColor=enemy.type==="spitter"?"#7cff8d":"#ff5f5f";
    }
    ctx.fillStyle=enemy.type==="spitter"?"#8dff87":"#ff6a66";
    ctx.fillRect(-4,-29,2,2);
    ctx.fillRect(2,-29,2,2);
    ctx.restore();
  }

  if(enemy.type==="spitter"){
    ctx.fillStyle="#8aff8d";
    ctx.beginPath();
    ctx.arc(0,-22,4,0,Math.PI);
    ctx.fill();
  }

  if(enemy.type==="bomber"){
    ctx.save();
    if(mode.glow){ctx.shadowBlur=12;ctx.shadowColor="#ff9a4e";}
    ctx.fillStyle="#d88342";
    ctx.beginPath();
    ctx.arc(0,-3,8,0,Math.PI*2);
    ctx.fill();
    ctx.restore();
  }

  if(enemy.type==="charger" && mode.detail>=3){
    ctx.fillStyle="#4b332f";
    ctx.fillRect(-16,-16,7,10);
    ctx.fillRect(9,-16,7,10);
  }

  if(enemy.elite){
    ctx.strokeStyle="#ffd166";
    ctx.lineWidth=1.5;
    ctx.globalAlpha=.75;
    ctx.strokeRect(-14,-20,28,31);
  }

  if(enemy.boss){
    // 보스 실루엣과 약점이 일반 좀비와 확실히 다르게 보이도록 한다.
    if(mode.detail>=3){
      ctx.strokeStyle="#352127";
      ctx.lineWidth=4;
      ctx.beginPath();
      ctx.moveTo(-12,-32);ctx.lineTo(-22,-45);
      ctx.moveTo(12,-32);ctx.lineTo(22,-45);
      ctx.stroke();
    }

    if(!enemy.weakBroken){
      ctx.save();
      if(mode.glow){
        ctx.shadowBlur=18;
        ctx.shadowColor="#ffe36a";
      }
      ctx.fillStyle="#ffe36a";
      ctx.beginPath();
      ctx.arc(9,-10,6,0,Math.PI*2);
      ctx.fill();
      ctx.restore();
    }
  }

  ctx.restore();
}

function drawBullets(){

  const mode=GRAPHICS_MODES[graphicsMode] || GRAPHICS_MODES.normal;

  const multiplayerCount=
    multiplayer.active
      ?
      Math.max(
        1,
        multiplayer.members.size ||
        players.size ||
        1
      )
      :
      1;

  const crowdedMultiplayer=
    multiplayerCount>=2;

  const allowBulletTrails=
    mode.detail>=3 &&
    !crowdedMultiplayer &&
    bullets.length<110;

  const allowEnemyBulletTrails=
    mode.detail>=4 &&
    !crowdedMultiplayer &&
    enemyBullets.length<90;

  const allowBulletGlow=
    mode.glow &&
    !crowdedMultiplayer;

  for(const bullet of bullets){
    const p=project(bullet.x,bullet.y);

    if(allowBulletTrails && Number.isFinite(bullet.vx) && Number.isFinite(bullet.vy)){
      const len=mode.detail>=6?20:12;
      const speed=Math.hypot(bullet.vx,bullet.vy)||1;
      ctx.save();
      ctx.globalAlpha=mode.detail>=6?.5:.28;
      ctx.strokeStyle=bullet.color;
      ctx.lineWidth=Math.max(1,bullet.radius*(mode.detail>=6?1.3:.8));
      if(allowBulletGlow){
        ctx.shadowBlur=mode.detail>=6?14:8;
        ctx.shadowColor=bullet.color;
      }
      ctx.beginPath();
      ctx.moveTo(p.x,p.y);
      ctx.lineTo(
        p.x-bullet.vx/speed*len,
        p.y-bullet.vy/speed*len*WORLD_Y_SCALE
      );
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    if(allowBulletGlow){
      ctx.shadowBlur=mode.detail>=6?13:7;
      ctx.shadowColor=bullet.color;
    }
    ctx.fillStyle=bullet.color;
    ctx.beginPath();
    ctx.arc(p.x,p.y,bullet.radius,0,Math.PI*2);
    ctx.fill();
    ctx.restore();
  }

  for(const bullet of enemyBullets){
    const p=project(bullet.x,bullet.y);

    if(allowEnemyBulletTrails && Number.isFinite(bullet.vx) && Number.isFinite(bullet.vy)){
      const speed=Math.hypot(bullet.vx,bullet.vy)||1;
      ctx.save();
      ctx.globalAlpha=.32;
      ctx.strokeStyle="#ff786e";
      ctx.lineWidth=Math.max(1,bullet.radius*.8);
      if(allowBulletGlow){ctx.shadowBlur=10;ctx.shadowColor="#ff4f62";}
      ctx.beginPath();
      ctx.moveTo(p.x,p.y);
      ctx.lineTo(p.x-bullet.vx/speed*13,p.y-bullet.vy/speed*13*WORLD_Y_SCALE);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    if(allowBulletGlow){ctx.shadowBlur=10;ctx.shadowColor="#ff4f62";}
    ctx.fillStyle="#ff786e";
    ctx.beginPath();
    ctx.arc(p.x,p.y,bullet.radius,0,Math.PI*2);
    ctx.fill();
    ctx.restore();
  }
}

function drawParticles(){

  const mode=GRAPHICS_MODES[graphicsMode] || GRAPHICS_MODES.normal;

  for(
    const particle
    of particles
  ){

    const p=
      project(
        particle.x,
        particle.y
      );

    const alpha=
      clamp(
        particle.life/
        particle.maxLife,
        0,
        1
      );

    ctx.save();
    ctx.globalAlpha=alpha;

    if(mode.glow && ["spark","flame","muzzle","slash","shockwave"].includes(particle.type)){
      ctx.shadowBlur=16;
      ctx.shadowColor=particle.color || "#fff";
    }

    if(particle.type==="blood"){
      ctx.fillStyle=particle.color;
      ctx.beginPath();
      ctx.arc(p.x,p.y,3,0,Math.PI*2);
      ctx.fill();
    }

    if(particle.type==="spark"){
      const vx=particle.vx||0;
      const vy=(particle.vy||0)*WORLD_Y_SCALE;
      const len=Math.hypot(vx,vy)||1;
      const trail=(particle.size||2)*4;
      ctx.strokeStyle=particle.color||"#fff";
      ctx.lineWidth=Math.max(.8,(particle.size||2)*alpha);
      ctx.beginPath();
      ctx.moveTo(p.x,p.y);
      ctx.lineTo(p.x-vx/len*trail,p.y-vy/len*trail);
      ctx.stroke();
    }

    if(particle.type==="smoke"){
      ctx.fillStyle=particle.color||"#4a4440";
      ctx.globalAlpha=alpha*.42;
      ctx.beginPath();
      ctx.arc(p.x,p.y,(particle.size||8)*(1.1-alpha*.15),0,Math.PI*2);
      ctx.fill();
    }

    if(particle.type==="flame"){
      const size=particle.size||6;
      ctx.fillStyle=particle.color||"#ff7a2c";
      ctx.beginPath();
      ctx.ellipse(p.x,p.y,size*.6,size*1.35,0,0,Math.PI*2);
      ctx.fill();

      if(mode.detail>=2){
        ctx.globalAlpha=alpha*.75;
        ctx.fillStyle="#fff0a6";
        ctx.beginPath();
        ctx.ellipse(p.x,p.y+size*.15,size*.24,size*.65,0,0,Math.PI*2);
        ctx.fill();
      }
    }

    if(particle.type==="flash"){
      const radius=(particle.radius||30)*(1-alpha*.3);
      const g=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,radius);
      g.addColorStop(0,particle.color||"rgba(255,255,255,1)");
      g.addColorStop(1,"rgba(255,120,20,0)");
      ctx.globalAlpha=alpha*.85;
      ctx.fillStyle=g;
      ctx.beginPath();
      ctx.arc(p.x,p.y,radius,0,Math.PI*2);
      ctx.fill();
    }

    if(particle.type==="explosion"){
      const progress=1-alpha;
      const radius=particle.radius*(.2+progress*.78);

      const g=ctx.createRadialGradient(
        p.x,p.y,Math.max(1,radius*.05),
        p.x,p.y,Math.max(2,radius)
      );
      g.addColorStop(0,"rgba(255,250,190,.95)");
      g.addColorStop(.28,"rgba(255,183,70,.9)");
      g.addColorStop(.62,"rgba(255,76,31,.58)");
      g.addColorStop(1,"rgba(70,20,8,0)");

      ctx.globalAlpha=Math.min(1,alpha*1.7);
      ctx.fillStyle=g;
      ctx.beginPath();
      ctx.arc(p.x,p.y,radius,0,Math.PI*2);
      ctx.fill();
    }

    if(particle.type==="shockwave"){
      const progress=1-alpha;
      const radius=(particle.radius||60)*(.15+progress*.85);
      ctx.globalAlpha=alpha*.82;
      ctx.strokeStyle=particle.color||"#ffb24b";
      ctx.lineWidth=Math.max(1,(particle.width||6)*alpha);
      ctx.beginPath();
      ctx.arc(p.x,p.y,radius,0,Math.PI*2);
      ctx.stroke();
    }

    if(particle.type==="muzzle"){
      const size=(particle.size||16)*(.6+alpha*.6);
      const angle=particle.angle||0;
      ctx.translate(p.x,p.y);
      ctx.rotate(angle);
      ctx.fillStyle=particle.color||"#ffe69d";
      ctx.beginPath();
      ctx.moveTo(0,0);
      ctx.lineTo(size,0);
      ctx.lineTo(size*.28,-size*.3);
      ctx.lineTo(size*.48,0);
      ctx.lineTo(size*.28,size*.3);
      ctx.closePath();
      ctx.fill();
    }

    if(particle.type==="slash"){
      const progress=1-alpha;
      const radius=(particle.range||80)*WORLD_Y_SCALE*(.72+progress*.2);
      const angle=particle.angle||0;
      const arc=particle.arc||1.5;
      ctx.translate(p.x,p.y);
      ctx.scale(1,1/WORLD_Y_SCALE);
      ctx.strokeStyle=particle.color||"#fff";
      ctx.lineCap="round";
      ctx.globalAlpha=Math.min(1,alpha*1.5);

      for(let layer=0;layer<(mode.detail>=3?3:2);layer++){
        ctx.lineWidth=Math.max(1,(particle.width||8)*(1-layer*.3)*alpha);
        ctx.globalAlpha=alpha*(layer===0?.9:.35);
        ctx.beginPath();
        ctx.arc(
          0,
          0,
          radius+layer*5,
          angle-arc/2+progress*.18,
          angle+arc/2+progress*.18
        );
        ctx.stroke();
      }
    }


    if(particle.type==="slashWave"){
      const progress=1-alpha;
      const radius=(particle.range||90)*(.55+progress*.58);
      const angle=particle.angle||0;
      const arc=particle.arc||1.5;
      ctx.translate(p.x,p.y);
      ctx.scale(1,1/WORLD_Y_SCALE);
      ctx.globalAlpha=alpha*.78;
      ctx.strokeStyle=particle.color||"#fff";
      ctx.lineCap="round";
      ctx.lineWidth=Math.max(1,8*alpha);
      ctx.beginPath();
      ctx.arc(0,0,radius,angle-arc/2,angle+arc/2);
      ctx.stroke();

      if(mode.detail>=4){
        ctx.globalAlpha=alpha*.26;
        ctx.lineWidth=Math.max(2,20*alpha);
        ctx.beginPath();
        ctx.arc(0,0,radius+4,angle-arc/2,angle+arc/2);
        ctx.stroke();
      }
    }

    if(particle.type==="electricArc"){
      const len=particle.length||55;
      const angle=particle.angle||0;
      ctx.translate(p.x,p.y);
      ctx.rotate(angle);
      ctx.strokeStyle=particle.color||"#7eefff";
      ctx.lineWidth=Math.max(1,2.4*alpha);
      ctx.beginPath();
      ctx.moveTo(0,0);
      const segments=mode.detail>=5?8:5;
      for(let i=1;i<=segments;i++){
        const xx=len*i/segments;
        const yy=(i===segments?0:random(-8,8))*(1-alpha*.3);
        ctx.lineTo(xx,yy);
      }
      ctx.stroke();
    }

    if(particle.type==="debris"){
      ctx.translate(p.x,p.y);
      ctx.rotate(particle.rotation||0);
      ctx.fillStyle=particle.color||"#6a3a25";
      const size=particle.size||3;
      ctx.fillRect(-size,-size*.45,size*2,size*.9);
    }

    if(particle.type==="ember"){
      const size=particle.size||2;
      ctx.fillStyle=particle.color||"#ff9a3d";
      ctx.beginPath();
      ctx.arc(p.x,p.y,size,0,Math.PI*2);
      ctx.fill();
    }

    if(particle.type==="fireball"){
      const progress=1-alpha;
      const radius=(particle.radius||40)*(.25+progress*.78);
      const g=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,radius);
      g.addColorStop(0,"rgba(255,255,210,.95)");
      g.addColorStop(.22,"rgba(255,216,88,.92)");
      g.addColorStop(.55,"rgba(255,92,30,.76)");
      g.addColorStop(1,"rgba(110,18,4,0)");
      ctx.globalAlpha=Math.min(1,alpha*1.7);
      ctx.fillStyle=g;
      ctx.beginPath();
      ctx.arc(p.x,p.y,radius,0,Math.PI*2);
      ctx.fill();
    }

    if(particle.type==="burnAura"){
      const progress=1-alpha;
      const radius=(particle.radius||24)*(.7+progress*.45);
      ctx.strokeStyle=particle.color||"#ff5a25";
      ctx.globalAlpha=alpha*.65;
      ctx.lineWidth=Math.max(1,5*alpha);
      ctx.beginPath();
      ctx.arc(p.x,p.y,radius,0,Math.PI*2);
      ctx.stroke();
    }

    ctx.restore();

  }

  for(
    const text
    of floatingTexts
  ){

    const p=
      project(
        text.x,
        text.y,
        45
      );

    const alpha=
      clamp(
        text.life/
        text.maxLife,
        0,
        1
      );

    ctx.save();
    ctx.globalAlpha=alpha;
    ctx.fillStyle=text.color;
    ctx.font=`bold ${text.size}px sans-serif`;
    ctx.textAlign="center";
    ctx.fillText(
      text.text,
      p.x,
      p.y-(1-alpha)*25
    );
    ctx.restore();

  }

}

function drawRain(){

  if(
    weather!==
      "rain" &&
    weather!==
      "heavyRain"
  ){

    return;

  }

  const mode=GRAPHICS_MODES[graphicsMode] || GRAPHICS_MODES.normal;
  if(mode.rainScale<=0) return;

  ctx.save();

  ctx.lineCap=
    "round";

  const stride=Math.max(1,Math.round(1/Math.max(.15,mode.rainScale)));

  for(
    let rainIndex=0;
    rainIndex<rainDrops.length;
    rainIndex+=stride
  ){

    const drop=rainDrops[rainIndex];

    ctx.strokeStyle=
      `rgba(205,229,245,${lerp(.08,.34,drop.depth)})`;

    ctx.lineWidth=
      drop.width;

    ctx.beginPath();

    ctx.moveTo(
      drop.x,
      drop.y
    );

    ctx.lineTo(
      drop.x-
      drop.length*
      .13,
      drop.y+
      drop.length
    );

    ctx.stroke();

  }

  if(mode.detail>=3){
    for(const splash of rainSplashes){
      const a=clamp(splash.life/splash.maxLife,0,1);
      ctx.globalAlpha=a*.5;
      ctx.strokeStyle="rgba(210,235,248,.7)";
      ctx.lineWidth=1;
      ctx.beginPath();
      ctx.ellipse(splash.x,splash.y,splash.size*(1-a*.2),splash.size*.28,0,0,Math.PI*2);
      ctx.stroke();
    }
  }

  ctx.restore();

}


function drawUltraCinematicGrade(){
  if(graphicsMode!=="ultra") return;

  const daylight=typeof getDaylightLevel==="function"?getDaylightLevel():1;
  const vignette=ctx.createRadialGradient(
    WIDTH*.5,HEIGHT*.48,Math.min(WIDTH,HEIGHT)*.18,
    WIDTH*.5,HEIGHT*.48,Math.max(WIDTH,HEIGHT)*.72
  );
  vignette.addColorStop(0,"rgba(255,255,255,0)");
  vignette.addColorStop(.68,"rgba(4,8,12,.03)");
  vignette.addColorStop(1,daylight<.35?"rgba(1,5,12,.42)":"rgba(2,5,8,.24)");
  ctx.fillStyle=vignette;
  ctx.fillRect(0,0,WIDTH,HEIGHT);

  if(weather==="rain"||weather==="heavyRain"){
    ctx.globalAlpha=.08;
    for(let i=0;i<7;i++){
      const y=HEIGHT*(.62+i*.045);
      const g=ctx.createLinearGradient(0,y,WIDTH,y);
      g.addColorStop(0,"transparent");
      g.addColorStop(.5,i%2?"rgba(90,190,255,.45)":"rgba(255,130,90,.34)");
      g.addColorStop(1,"transparent");
      ctx.fillStyle=g;
      ctx.fillRect(0,y,WIDTH,1);
    }
    ctx.globalAlpha=1;
  }
}

/* =========================================================
   v63 · 웨이브/이벤트 반응형 배경 색상과 밝기

   캐릭터와 HUD 가독성을 유지하기 위해 도시 배경을 그린 직후,
   적과 플레이어를 그리기 전에만 색조 레이어를 적용한다.
========================================================= */
function v63DrawDynamicBackdrop(){
  if(state!=="playing" && state!=="shop") return;

  const t=Number.isFinite(runTime)?runTime:0;
  const currentWave=Math.max(1,Number(wave)||1);
  const cycle=(currentWave%12)/12;
  const pulse=.5+.5*Math.sin(t*.22+currentWave*.61);

  // 기본 웨이브 색상은 천천히 순환한다. 강도는 낮게 유지한다.
  const palettes=[
    [34,92,128],
    [37,112,95],
    [88,72,139],
    [132,72,76],
    [116,96,48],
    [47,82,132]
  ];
  const paletteIndex=Math.floor(cycle*palettes.length)%palettes.length;
  let [r,g,b]=palettes[paletteIndex];
  let tintAlpha=.045+.025*pulse;
  let lightAlpha=.012+.018*pulse;
  let darkAlpha=.018*(1-pulse);

  // 특수 이벤트는 배경 분위기를 분명하게 바꾸되 전투 오브젝트는 덮지 않는다.
  const event=(typeof v56State!=="undefined" && v56State)?v56State.currentEvent:null;
  if(event){
    const eventStyle={
      bloodMoon:[190,34,54,.14,.018,.045],
      titanMarch:[191,119,43,.105,.025,.035],
      eliteHunt:[133,67,190,.115,.018,.038],
      frenzyNight:[192,49,102,.13,.012,.055],
      supplyRush:[30,164,171,.115,.045,.015]
    }[event.id];
    if(eventStyle){
      [r,g,b,tintAlpha,lightAlpha,darkAlpha]=eventStyle;
      tintAlpha+=pulse*.018;
    }
  }else if(gameMode==="daily" && typeof v56State!=="undefined" && v56State?.daily){
    // 일일 도전은 일반 모드와 구별되는 은은한 금청색을 사용한다.
    r=76; g=126; b=155;
    tintAlpha=.07+.018*pulse;
    lightAlpha=.022+.012*pulse;
  }

  ctx.save();
  ctx.fillStyle=`rgba(${r},${g},${b},${clamp(tintAlpha,0,.2)})`;
  ctx.fillRect(0,0,WIDTH,HEIGHT);

  if(lightAlpha>0){
    ctx.globalCompositeOperation="screen";
    const glow=ctx.createRadialGradient(
      WIDTH*(.2+.6*cycle),
      HEIGHT*(.16+.1*Math.sin(t*.08)),
      0,
      WIDTH*.5,
      HEIGHT*.35,
      Math.max(WIDTH,HEIGHT)*.72
    );
    glow.addColorStop(0,`rgba(${Math.min(255,r+85)},${Math.min(255,g+85)},${Math.min(255,b+85)},${clamp(lightAlpha,0,.1)})`);
    glow.addColorStop(1,"rgba(255,255,255,0)");
    ctx.fillStyle=glow;
    ctx.fillRect(0,0,WIDTH,HEIGHT);
  }

  if(darkAlpha>0){
    ctx.globalCompositeOperation="source-over";
    ctx.fillStyle=`rgba(2,7,14,${clamp(darkAlpha,0,.1)})`;
    ctx.fillRect(0,0,WIDTH,HEIGHT);
  }
  ctx.restore();
}

let enemyEdgeIndicatorCache=[];
let enemyEdgeIndicatorNextUpdate=0;

function drawEnemyEdgeIndicators(){

  if(
    state!=="playing" ||
    !player
  ){
    return;
  }

  const now=
    performance.now();

  if(
    now>=
    enemyEdgeIndicatorNextUpdate
  ){
    enemyEdgeIndicatorNextUpdate=
      now+
      (
        multiplayer.active &&
        (
          multiplayer.members.size ||
          players.size
        )>=3
          ?
          140
          :
          95
      );

    const visibleMargin=
      44;

    const candidates=[];

    for(
      const enemy of enemies
    ){
      if(
        !enemy ||
        enemy.dead
      ){
        continue;
      }

      const point=
        project(
          enemy.x,
          enemy.y
        );

      const offscreen=
        point.x<
          -visibleMargin ||
        point.x>
          WIDTH+
          visibleMargin ||
        point.y<
          -visibleMargin ||
        point.y>
          HEIGHT+
          visibleMargin;

      if(
        !offscreen
      ){
        continue;
      }

      candidates.push(
        {
          enemy,
          point,
          distance:
            Math.hypot(
              enemy.x-
              player.x,
              enemy.y-
              player.y
            )
        }
      );
    }

    candidates.sort(
      (
        a,
        b
      ) =>
        (
          b.enemy.boss
            ?
            1
            :
            0
        )-
        (
          a.enemy.boss
            ?
            1
            :
            0
        ) ||
        a.distance-
        b.distance
    );

    enemyEdgeIndicatorCache=
      candidates.slice(
        0,
        7
      );
  }

  const margin=
    34;

  for(
    const item of enemyEdgeIndicatorCache
  ){
    const dx=
      item.point.x-
      WIDTH/
      2;

    const dy=
      item.point.y-
      HEIGHT/
      2;

    const length=
      Math.hypot(
        dx,
        dy
      ) ||
      1;

    const nx=
      dx/
      length;

    const ny=
      dy/
      length;

    const maxX=
      WIDTH/
      2-
      margin;

    const maxY=
      HEIGHT/
      2-
      margin;

    const scale=
      Math.min(
        maxX/
        Math.max(
          Math.abs(nx),
          .0001
        ),
        maxY/
        Math.max(
          Math.abs(ny),
          .0001
        )
      );

    const x=
      WIDTH/
      2+
      nx*
      scale;

    const y=
      HEIGHT/
      2+
      ny*
      scale;

    const angle=
      Math.atan2(
        ny,
        nx
      );

    ctx.save();
    ctx.translate(
      x,
      y
    );
    ctx.rotate(
      angle
    );

    ctx.globalAlpha=
      item.enemy.boss
        ?
        1
        :
        .82;

    ctx.fillStyle=
      item.enemy.boss
        ?
        "#ff5f7d"
        :
        item.enemy.elite
          ?
          "#ffd166"
          :
          "#f4f7f8";

    ctx.beginPath();
    ctx.moveTo(
      13,
      0
    );
    ctx.lineTo(
      -7,
      -7
    );
    ctx.lineTo(
      -4,
      0
    );
    ctx.lineTo(
      -7,
      7
    );
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

}

function draw(){

  drawCity();
  v63DrawDynamicBackdrop();

  const sorted=[
    ...enemies
      .filter(
        enemy =>
          !enemy.dead
      )
      .map(
        enemy => ({
          y:enemy.y,
          type:"enemy",
          value:enemy
        })
      ),

    ...Array.from(players.values())
      .filter(member=>member && !member.dead)
      .map(
        member => ({
          y:member.y,
          type:"player",
          value:member
        })
      )
  ].sort(
    (a,b) =>
      a.y-
      b.y
  );

  for(
    const item
    of sorted
  ){

    if(
      item.type===
      "enemy"
    ){

      drawEnemy(
        item.value
      );

    }else{

      drawPlayer(
        item.value
      );

    }

  }

  drawBullets();

  drawParticles();

  drawRain();

  drawAtmosphere();


  drawUltraCinematicGrade();

  /*
    마지막 적이 화면 밖에 남아도 방향을 찾을 수 있게
    후처리 위에 가장자리 화살표를 표시한다.
  */
  drawEnemyEdgeIndicators();
}

/* =========================================================
   관리자 이벤트
========================================================= */

$("adminLoginButton").onclick=
  loginAdmin;

$("adminLoginCloseButton").onclick=
  closeAdminLogin;

$("adminPanelCloseButton").onclick=
  closeAdminPanel;

$("adminFloatingButton").onclick=
  openAdminPanel;

$("adminProfileLevelApplyButton").onclick=
  () => {

    setAdminProfileLevel(
      $("adminProfileLevelInput").value
    );

  };

$("adminProfileLevelPlusButton").onclick=
  () => {

    setAdminProfileLevel(
      getProfileStats().level+
      10
    );

  };

$("adminRunLevelApplyButton").onclick=
  () => {

    setAdminRunLevel(
      $("adminRunLevelInput").value
    );

  };

$("adminRunLevelPlusButton").onclick=
  () => {

    setAdminRunLevel(
      (
        player?.level||
        1
      )+
      10
    );

  };

$("adminPetResetButton").onclick=
  () => {

    const accepted=
      confirm(
        "보유 펫과 장착 펫을 모두 초기화하고 정찰 드론 1마리만 남기시겠습니까?"
      );

    if(
      !accepted
    ){
      return;
    }

    resetAllPetProgress();

  };

$("adminHealButton").onclick=
  () => {

    if(
      !adminRequireRun()
    ){

      return;

    }

    player.hp=
      player.maxHp;

  };

$("adminUltButton").onclick=
  () => {

    if(
      !adminRequireRun()
    ){

      return;

    }

    player.ultimate=
      100;

  };

$("adminInvincibleButton").onclick=
  () => {

    if(
      !adminRequireRun()
    ){

      return;

    }

    adminInvincible=
      !adminInvincible;

    $("adminInvincibleButton").textContent=
      adminInvincible
        ?
        "무적 ON"
        :
        "무적 OFF";

  };

$("adminKillButton").onclick=
  () => {

    if(
      !adminRequireRun()
    ){

      return;

    }

    for(
      const enemy
      of enemies
    ){

      if(
        !enemy.dead
      ){

        killEnemy(
          enemy,
          player
        );

      }

    }

  };

$("adminMoneyButton").onclick=
  () => {

    if(
      !adminRequireRun()
    ){

      return;

    }

    money +=
      10000;

  };

$("adminCoreButton").onclick=
  () => {

    save.prism +=
      50;

    persist();

    renderJobs();
    refreshProfileSummary();

  };

$("adminUnlockJobsButton").onclick=
  () => {

    save.ownedJobs=
      Object.keys(
        JOBS
      );

    persist();

    renderJobs();

  };

$("adminUnlockEvolutionsButton").onclick=
  () => {

    if(
      !adminRequireRun()
    ){
      return;
    }

    player.unlockedEvolutions=
      {
        ...(
          player.unlockedEvolutions ||
          {}
        )
      };

    for(
      const id
      of Object.keys(
        WEAPONS
      )
    ){

      if(
        id!==
        "rainbow"
      ){

        player.unlockedEvolutions[id]=
          true;

      }

    }

    notifyMultiplayerLoadoutChanged();

    showMessage(
      "현재 판 모든 무기 진화 적용",
      "다음 게임에는 유지되지 않습니다."
    );

  };

$("adminRainbowButton").onclick=
  () => {

    if(
      !adminRequireRun()
    ){

      return;

    }

    if(
      !player.weaponSlots.includes(
        "rainbow"
      )
    ){

      player.weaponSlots.push(
        "rainbow"
      );

    }

    player.activeSlot=
      player.weaponSlots.indexOf(
        "rainbow"
      );

    notifyMultiplayerLoadoutChanged();

  };

$("adminMaxWeaponButton").onclick=
  () => {

    if(
      !adminRequireRun()
    ){

      return;

    }

    const weaponId=
      getWeaponId();

    /*
      현재 판의 player 객체만 수정한다.
      save.weaponMastery나 다른 영구 저장 데이터는 절대 수정하지 않는다.
    */
    player.weaponLevels[
      weaponId
    ]=
      10;

    notifyMultiplayerLoadoutChanged();

    showMessage(
      "현재 무기 임시 +10",
      "다음 새 게임에는 유지되지 않습니다."
    );

  };

$("adminWaveButton").onclick=
  () => {

    if(
      !adminRequireRun()
    ){

      return;

    }

    const target=
      clamp(
        Number(
          $("adminWaveInput").value
        ) ||
        1,
        1,
        9999
      );

    enemies.length=
      0;

    bullets.length=
      0;

    enemyBullets.length=
      0;

    wave=
      target-
      1;

    closeAdminPanel();

    startWave();

  };

$("adminPlusWaveButton").onclick=
  () => {

    $("adminWaveInput").value=
      wave+
      10;

    $("adminWaveButton").click();

  };

$("adminWeatherButton").onclick=
  () => {

    if(
      !adminRequireRun()
    ){
      return;
    }

    weather=
      $("adminWeatherSelect").value;

    rainDrops.length=
      0;

  };

$("adminDisableButton").onclick=
  () => {

    adminMode=
      false;

    adminInvincible=
      false;

    updateAdminButton();

    closeAdminPanel();

  };


/* =========================================================
   멀티플레이 · 공개 방 · 랜덤 매치
========================================================= */

function requireOnline(){
  if(!sbClient){
    throw new Error("Supabase 연결을 사용할 수 없습니다.");
  }
}

function markMultiplayerPacket(){
  multiplayer.lastPacketAt=
    performance.now();

  multiplayer.packetTimeoutStrikes=
    0;

  multiplayer.lastPacketTimeoutCheckAt=
    0;
}

function handleMultiplayerSendStatus(
  status,
  event,
  options={}
){

  const ok=
    status===undefined ||
    status===null ||
    status==="ok";

  if(ok){
    multiplayer.sendFailures=
      Math.max(
        0,
        multiplayer.sendFailures-1
      );

    return status;
  }

  multiplayer.sendFailures++;

  /*
    전송 실패가 시작되면 짧게 송신을 쉬어
    rate-limit 상태에서 계속 패킷을 밀어 넣지 않는다.
  */
  if(
    event==="input" ||
    event==="snapshot" ||
    event==="world_frame" ||
    event==="projectiles"
  ){
    multiplayer.networkBackoffUntil=
      Math.max(
        multiplayer.networkBackoffUntil,
        performance.now()+1800
      );
  }

  if(
    options.silent!==true
  ){
    console.warn(
      `멀티 이벤트 전송 상태: ${event}`,
      status
    );
  }

  if(
    multiplayer.sendFailures>=18 &&
    multiplayer.active &&
    !multiplayer.reconnecting
  ){
    scheduleRealtimeReconnect(
      "패킷 전송 실패가 반복됨"
    );
  }

  return status;
}

function sendRoomEvent(event,payload={},options={}){
  const channel=
    multiplayer.channel;

  if(!channel){
    return Promise.resolve(
      "no_channel"
    );
  }

  const throttledEvent=
    event==="input" ||
    event==="snapshot" ||
    event==="world_frame" ||
    event==="projectiles";

  const coalescable=
    throttledEvent &&
    options.silent===true &&
    !options.criticalId;

  if(
    throttledEvent &&
    !options.criticalId &&
    performance.now()<
      multiplayer.networkBackoffUntil
  ){
    return Promise.resolve(
      "backoff"
    );
  }

  if(
    coalescable &&
    multiplayer.inFlightEvents.has(
      event
    )
  ){
    return Promise.resolve(
      "coalesced"
    );
  }

  if(coalescable){
    multiplayer.inFlightEvents.add(
      event
    );
  }

  const seq=
    ++multiplayer.eventSeq;

  const envelope={
    ...payload,

    __lw:{
      seq,
      sentAt:Date.now(),
      sender:save.playerId,
      sessionId:multiplayer.sessionId,
      criticalId:
        options.criticalId||
        null
    }
  };

  const clearInFlight=() => {
    if(coalescable){
      multiplayer.inFlightEvents.delete(
        event
      );
    }
  };

  try{
    return Promise.resolve(
      channel.send({
        type:"broadcast",
        event,
        payload:envelope
      })
    )
      .then(
        status => {
          clearInFlight();

          return handleMultiplayerSendStatus(
            status,
            event,
            options
          );
        }
      )
      .catch(
        error => {
          clearInFlight();

          multiplayer.sendFailures++;

          if(
            options.silent!==true
          ){
            console.warn(
              `멀티 이벤트 전송 실패: ${event}`,
              error
            );
          }

          if(
            multiplayer.sendFailures>=18 &&
            multiplayer.active &&
            !multiplayer.reconnecting
          ){
            scheduleRealtimeReconnect(
              "패킷 전송 예외가 반복됨"
            );
          }

          return "error";
        }
      );

  }catch(error){

    clearInFlight();

    multiplayer.sendFailures++;

    if(
      options.silent!==true
    ){
      console.warn(
        `멀티 이벤트 즉시 전송 실패: ${event}`,
        error
      );
    }

    return Promise.resolve(
      "error"
    );
  }
}

function sendCriticalRoomEvent(event,payload={}){
  const criticalId=
    `${save.playerId}:${Date.now()}:${Math.random().toString(36).slice(2,8)}`;

  const retryDelays=[0,320,1050,2600];

  for(const delay of retryDelays){
    setTimeout(()=>{
      if(!multiplayer.active || !multiplayer.channel) return;
      sendRoomEvent(event,payload,{
        criticalId,
        silent:delay>0
      });
    },delay);
  }
}

function acceptCriticalPayload(payload){
  const id=payload?.__lw?.criticalId;
  if(!id) return true;
  if(multiplayer.seenCriticalEvents.has(id)) return false;
  multiplayer.seenCriticalEvents.add(id);
  if(multiplayer.seenCriticalEvents.size>240){
    const oldest=multiplayer.seenCriticalEvents.values().next().value;
    multiplayer.seenCriticalEvents.delete(oldest);
  }
  return true;
}

function updateMultiplayerLatency(payload){
  markMultiplayerPacket();

  const sentAt=Number(payload?.__lw?.sentAt)||0;
  if(!sentAt) return;

  if(
    !multiplayer.isHost &&
    multiplayer.lastPongAt &&
    performance.now()-multiplayer.lastPongAt<6000
  ){
    return;
  }

  const sample=Math.min(5000,Math.max(0,Date.now()-sentAt));
  const previous=multiplayer.latencyMs||sample;
  const delta=Math.abs(sample-previous);

  multiplayer.latencyMs=
    multiplayer.latencyMs
      ? lerp(multiplayer.latencyMs,sample,.14)
      : sample;

  multiplayer.jitterMs=
    multiplayer.jitterMs
      ? lerp(multiplayer.jitterMs,delta,.16)
      : delta;
}

function getLocalNetworkControl(){
  if(player && player.local){
    const control=getPlayerControl(player);
    return{
      x:Number(control.x)||0,
      y:Number(control.y)||0,
      aimX:Number(control.aimX)||1,
      aimY:Number(control.aimY)||0,
      firing:Boolean(control.firing),
      auto:false
    };
  }

  return{
    x:Number(input.moveX)||0,
    y:Number(input.moveY)||0,
    aimX:Number(input.aimX)||1,
    aimY:Number(input.aimY)||0,
    firing:Boolean(input.firing),
    auto:false
  };
}

function multiplayerInputSignature(control){
  const q=value=>Math.round((Number(value)||0)*100)/100;
  return [
    q(control.x),
    q(control.y),
    q(control.aimX),
    q(control.aimY),
    control.firing?1:0,
    control.auto?1:0
  ].join("|");
}

function sendMultiplayerInput(force=false){
  if(
    !multiplayer.active ||
    !multiplayer.channel ||
    multiplayer.isHost
  ){
    return;
  }

  const now=performance.now();
  const control=getLocalNetworkControl();
  const signature=multiplayerInputSignature(control);
  const changed=signature!==multiplayer.lastInputSignature;

  if(
    !force &&
    !changed &&
    now-multiplayer.lastInputSentAt<450
  ){
    return;
  }

  multiplayer.lastInputSignature=signature;
  multiplayer.lastInputSentAt=now;

  sendRoomEvent("input",{
    playerId:save.playerId,
    x:control.x,
    y:control.y,
    aimX:control.aimX,
    aimY:control.aimY,
    firing:control.firing,
    auto:control.auto
  },{silent:true});
}


function sanitizeMultiplayerLoadout(
  payload,
  target=null
){

  const existingSlots=
    Array.isArray(
      target?.weaponSlots
    )
      ?
      target.weaponSlots
      :
      [
        "pistol"
      ];

  const incomingSlots=
    Array.isArray(
      payload?.weaponSlots
    )
      ?
      payload.weaponSlots
      :
      existingSlots;

  const weaponSlots=
    [
      ...new Set(
        incomingSlots.filter(
          id =>
            typeof id==="string" &&
            Boolean(
              WEAPONS[id]
            )
        )
      )
    ];

  if(
    !weaponSlots.length
  ){
    weaponSlots.push(
      "pistol"
    );
  }

  const requestedSlot=
    Math.floor(
      Number(
        payload?.activeSlot
      ) ||
      0
    );

  const activeSlot=
    clamp(
      requestedSlot,
      0,
      Math.max(
        0,
        weaponSlots.length-1
      )
    );

  const weaponLevels={
    ...(
      target?.weaponLevels ||
      {}
    )
  };

  if(
    payload?.weaponLevels &&
    typeof payload.weaponLevels===
      "object"
  ){
    for(
      const id of
      Object.keys(
        WEAPONS
      )
    ){
      const value=
        Number(
          payload.weaponLevels[id]
        );

      if(
        Number.isFinite(
          value
        )
      ){
        weaponLevels[id]=
          clamp(
            Math.floor(
              value
            ),
            0,
            99
          );
      }
    }
  }

  const validColors=
    new Set(
      COLORS.map(
        item =>
          item.type
      )
    );

  validColors.add(
    "rainbow"
  );

  const weaponColors={
    ...(
      target?.weaponColors ||
      {}
    )
  };

  if(
    payload?.weaponColors &&
    typeof payload.weaponColors===
      "object"
  ){
    for(
      const id of
      Object.keys(
        WEAPONS
      )
    ){
      const color=
        payload.weaponColors[id];

      if(
        validColors.has(
          color
        )
      ){
        weaponColors[id]=
          color;
      }
    }
  }

  const unlockedEvolutions={
    ...(
      target?.unlockedEvolutions ||
      {}
    )
  };

  if(
    payload?.unlockedEvolutions &&
    typeof payload.unlockedEvolutions===
      "object"
  ){
    for(
      const id of
      Object.keys(
        WEAPONS
      )
    ){
      if(
        payload.unlockedEvolutions[id]===
          true
      ){
        unlockedEvolutions[id]=
          true;
      }
    }
  }

  const incomingPetIds=
    Array.isArray(
      payload?.petIds
    )
      ?
      payload.petIds
      :
      payload?.petId
        ?
        [
          payload.petId
        ]
        :
        Array.isArray(
          target?.petIds
        )
          ?
          target.petIds
          :
          target?.petId
            ?
            [
              target.petId
            ]
            :
            [];

  const petIds=
    [
      ...new Set(
        incomingPetIds.filter(
          id =>
            typeof id===
              "string" &&
            Boolean(
              PETS[
                id
              ]
            )
        )
      )
    ];

  const petId=
    petIds[0] ||
    null;

  const incomingOwnedPets=
    Array.isArray(
      payload?.ownedPets
    )
      ?
      payload.ownedPets
      :
      (
        Array.isArray(
          target?.ownedPets
        )
          ?
          target.ownedPets
          :
          [
            "drone"
          ]
      );

  const ownedPets=
    [
      ...new Set(
        incomingOwnedPets.filter(
          id =>
            typeof id==="string" &&
            Boolean(
              PETS[
                id
              ]
            )
        )
      )
    ];

  if(
    !ownedPets.includes(
      "drone"
    )
  ){
    ownedPets.unshift(
      "drone"
    );
  }

  const meleeWeapon=
    payload?.meleeWeapon &&
    MELEE_WEAPONS[
      payload.meleeWeapon
    ]
      ?
      payload.meleeWeapon
      :
      (
        target?.meleeWeapon ||
        "wornSword"
      );

  const ownedMelee=
    Array.isArray(
      payload?.ownedMelee
    )
      ?
      [
        ...new Set(
          payload.ownedMelee.filter(
            id =>
              typeof id==="string" &&
              Boolean(
                MELEE_WEAPONS[id]
              )
          )
        )
      ]
      :
      [
        ...(
          target?.ownedMelee ||
          [
            "wornSword"
          ]
        )
      ];

  if(
    !ownedMelee.includes(
      "wornSword"
    )
  ){
    ownedMelee.unshift(
      "wornSword"
    );
  }

  const revision=
    Math.max(
      0,
      Math.floor(
        Number(
          payload?.loadoutRevision
        ) ||
        0
      )
    );

  return{
    playerId:
      typeof payload?.playerId==="string"
        ?
        payload.playerId
        :
        (
          typeof payload?.loadoutOwnerId==="string"
            ?
            payload.loadoutOwnerId
            :
            target?.id ||
            ""
        ),

    weaponSlots,
    activeSlot,
    weaponLevels,
    weaponColors,
    unlockedEvolutions,
    petIds,
    petId,
    ownedPets,
    meleeWeapon,
    ownedMelee,
    v82Skin:typeof payload?.v82Skin==="string"?payload.v82Skin:(target?.v82Skin||"default"),
    v82CombatSnapshot:payload?.v82CombatSnapshot&&typeof payload.v82CombatSnapshot==="object"?{
      hpMult:clamp(Number(payload.v82CombatSnapshot.hpMult)||1,.5,3),
      damageMult:clamp(Number(payload.v82CombatSnapshot.damageMult)||1,.5,3),
      speedMult:clamp(Number(payload.v82CombatSnapshot.speedMult)||1,.5,3),
      armorBonus:clamp(Number(payload.v82CombatSnapshot.armorBonus)||0,0,.7),
      regenBonus:clamp(Number(payload.v82CombatSnapshot.regenBonus)||0,0,20),
      shieldBonus:clamp(Number(payload.v82CombatSnapshot.shieldBonus)||0,0,500),
      rateBonus:clamp(Number(payload.v82CombatSnapshot.rateBonus)||0,0,2),
      critBonus:clamp(Number(payload.v82CombatSnapshot.critBonus)||0,0,.75)
    }:(target?.v82CombatSnapshot||null),
    loadoutRevision:
      revision
  };

}

function applyMultiplayerLoadout(
  target,
  payload
){

  if(
    !target
  ){
    return false;
  }

  const payloadOwnerId=
    typeof payload?.playerId==="string"
      ?
      payload.playerId
      :
      (
        typeof payload?.loadoutOwnerId==="string"
          ?
          payload.loadoutOwnerId
          :
          ""
      );

  /*
    v77 핵심:
    한 플레이어의 장비 패킷이 다른 플레이어 객체에 적용되는 것을 차단한다.
  */
  if(
    payloadOwnerId &&
    target.id &&
    payloadOwnerId!==
      target.id
  ){
    return false;
  }

  const clean=
    sanitizeMultiplayerLoadout(
      payload,
      target
    );

  const currentRevision=
    Math.max(
      0,
      Math.floor(
        Number(
          target._loadoutRevision
        ) ||
        0
      )
    );

  if(
    clean.loadoutRevision &&
    clean.loadoutRevision<
      currentRevision
  ){
    return false;
  }

  target.weaponSlots=
    [
      ...clean.weaponSlots
    ];

  target.activeSlot=
    clean.activeSlot;

  target.weaponLevels=
    {
      ...clean.weaponLevels
    };

  target.weaponColors=
    {
      ...clean.weaponColors
    };

  target.unlockedEvolutions=
    {
      ...clean.unlockedEvolutions
    };

  target.petIds=
    [
      ...clean.petIds
    ];

  target.petId=
    clean.petId;

  target.ownedPets=
    [
      ...clean.ownedPets
    ];

  if(
    !target.petStates ||
    typeof target.petStates!==
      "object"
  ){
    target.petStates=
      {};
  }

  target.meleeWeapon=
    clean.meleeWeapon;

  target.ownedMelee=
    [
      ...clean.ownedMelee
    ];

  target.v82Skin=clean.v82Skin||"default";
  if(clean.v82CombatSnapshot&&!target._v82CombatSnapshotApplied){
    target.v82CombatSnapshot={...clean.v82CombatSnapshot};
    if(typeof v82ApplyCombatSnapshot==="function") v82ApplyCombatSnapshot(target,target.v82CombatSnapshot);
    target._v82CombatSnapshotApplied=true;
  }

  target._loadoutRevision=
    Math.max(
      currentRevision,
      clean.loadoutRevision
    );

  if(
    target.id
  ){
    multiplayer.loadoutByPlayerId.set(
      target.id,
      {
        playerId:target.id,
        loadoutOwnerId:target.id,
        loadoutRevision:target._loadoutRevision || 0,
        weaponSlots:[...(target.weaponSlots || ["pistol"])],
        activeSlot:target.activeSlot || 0,
        weaponLevels:{...(target.weaponLevels || {})},
        weaponColors:{...(target.weaponColors || {})},
        unlockedEvolutions:{...(target.unlockedEvolutions || {})},
        petIds:getOwnerEquippedPets(target),
        petId:target.petId || null,
        ownedPets:[...(target.ownedPets || ["drone"])],
        meleeWeapon:target.meleeWeapon || "wornSword",
        ownedMelee:[...(target.ownedMelee || ["wornSword"])]
      }
    );
  }

  return true;

}

function makeMultiplayerLoadoutPayload(){

  if(
    !player
  ){
    return null;
  }

  return{
    playerId:
      player.id,

    loadoutOwnerId:
      player.id,

    loadoutRevision:
      multiplayer.localLoadoutRevision,

    weaponSlots:
      [
        ...(
          player.weaponSlots ||
          [
            "pistol"
          ]
        )
      ],

    activeSlot:
      player.activeSlot ||
      0,

    weaponLevels:
      {
        ...(
          player.weaponLevels ||
          {}
        )
      },

    weaponColors:
      {
        ...(
          player.weaponColors ||
          {}
        )
      },

    unlockedEvolutions:
      {
        ...(
          player.unlockedEvolutions ||
          {}
        )
      },

    petIds:
      getOwnerEquippedPets(
        player
      ),

    petId:
      player.petId ||
      null,

    ownedPets:
      [
        ...(
          player.ownedPets ||
          [
            "drone"
          ]
        )
      ],

    meleeWeapon:
      player.meleeWeapon ||
      "wornSword",

    ownedMelee:
      [
        ...(
          player.ownedMelee ||
          [
            "wornSword"
          ]
        )
      ],
    v82Skin:player.v82Skin||save.selectedSkinV82||"default",
    v82CombatSnapshot:player.v82CombatSnapshot?{...player.v82CombatSnapshot}:(typeof v82BuildCombatSnapshot==="function"?v82BuildCombatSnapshot(player.job):null)
  };

}

function sendMultiplayerLoadout(
  force=false
){

  if(
    !multiplayer.active ||
    !multiplayer.channel ||
    !player
  ){
    return;
  }

  if(
    multiplayer.isHost
  ){
    player._loadoutRevision=
      Math.max(
        Number(
          player._loadoutRevision
        ) ||
        0,
        multiplayer.localLoadoutRevision
      );

    multiplayer.snapshotTimer=
      0;

    /*
      호스트 자신의 무기/색상/펫 변경도 다른 참가자에게 즉시 전달한다.
    */
    sendLoadoutRoster();

    return;
  }

  const payload=
    makeMultiplayerLoadoutPayload();

  if(
    !payload
  ){
    return;
  }

  const revision=
    payload.loadoutRevision ||
    0;

  sendRoomEvent(
    "loadout_update",
    payload,
    {
      silent:
        true
    }
  );

  /*
    정상 ACK가 오면 재전송하지 않는다.
    실제 유실일 때만 한 번 더 보낸다.
  */
  if(
    force
  ){
    setTimeout(
      () => {

        if(
          multiplayer.active &&
          !multiplayer.isHost &&
          multiplayer.lastLoadoutAck<
            revision
        ){
          sendRoomEvent(
            "loadout_update",
            makeMultiplayerLoadoutPayload() ||
            payload,
            {
              silent:
                true
            }
          );
        }

      },
      850
    );
  }

}

function notifyMultiplayerLoadoutChanged(){

  if(
    !player
  ){
    return;
  }

  /*
    로컬 플레이어의 진화 정보도 플레이어 상태에 복사해
    호스트 시뮬레이션에서 다른 플레이어의 진화를 구분한다.
  */
  player.unlockedEvolutions=
    {
      ...(
        player.unlockedEvolutions ||
        {}
      )
    };

  multiplayer.localLoadoutRevision++;

  player._loadoutRevision=
    multiplayer.localLoadoutRevision;

  if(
    multiplayer.active
  ){
    /*
      색상 연타/연속 구매는 90ms 안의 마지막 상태만 전송한다.
    */
    clearTimeout(
      multiplayer.loadoutDebounceTimer
    );

    multiplayer.loadoutDebounceTimer=
      setTimeout(
        () => {

          multiplayer.loadoutDebounceTimer=
            0;

          sendMultiplayerLoadout(
            true
          );

        },
        90
      );
  }

}

function getWeaponVisualColor(
  owner
){

  const weaponId=
    getWeaponId(
      owner
    );

  if(
    weaponId===
      "rainbow"
  ){
    return `hsl(${performance.now()/4%360} 100% 65%)`;
  }

  if(
    weaponId===
      "rainbowCopy"
  ){
    return "#ff9ee7";
  }

  const colorType=
    (
      multiplayer.active &&
      !multiplayer.isHost &&
      owner?.local===false &&
      owner?._netWeaponColorType
    )
      ?
      owner._netWeaponColorType
      :
      (
        owner?.weaponColors?.[
          weaponId
        ] ||
        "power"
      );

  return(
    COLORS.find(
      color =>
        color.type===
        colorType
    )?.hex ||
    "#303c42"
  );

}


function refreshSharedMoneyUi(){

  if(
    ui.money
  ){
    ui.money.textContent=
      formatNumber(
        money
      );
  }

  if(
    ui.shopMoney
  ){
    ui.shopMoney.textContent=
      formatNumber(
        money
      );
  }

  if(
    ui.shop?.style.display===
      "flex"
  ){
    syncShopEconomyUI(
      {
        clearUpgradeResult:false
      }
    );
  }

}

function rememberProcessedMoneyRequest(
  requestId,
  result
){

  multiplayer.processedMoneyRequests.set(
    requestId,
    result
  );

  if(
    multiplayer.processedMoneyRequests.size>
      160
  ){
    const oldest=
      multiplayer.processedMoneyRequests.keys().next().value;

    multiplayer.processedMoneyRequests.delete(
      oldest
    );
  }

}

function broadcastSharedMoney(
  reason="sync"
){

  if(
    !multiplayer.active ||
    !multiplayer.isHost
  ){
    return;
  }

  sendRoomEvent(
    "money_sync",
    {
      money,
      reason
    },
    {
      silent:true
    }
  );

}

function spendSharedRunMoney(
  rawCost,
  actionKey,
  onApproved,
  onDenied
){

  const cost=
    Math.max(
      0,
      Math.floor(
        Number(
          rawCost
        ) ||
        0
      )
    );

  const key=
    String(
      actionKey ||
      "purchase"
    );

  if(
    cost<=0
  ){
    onApproved?.();
    return true;
  }

  if(
    !multiplayer.active ||
    multiplayer.isHost
  ){
    if(
      money<
      cost
    ){
      onDenied?.(
        "돈이 부족합니다."
      );
      return false;
    }

    money-=
      cost;

    refreshSharedMoneyUi();

    if(
      multiplayer.active &&
      multiplayer.isHost
    ){
      broadcastSharedMoney(
        key
      );
    }

    onApproved?.();
    return true;
  }

  if(
    multiplayer.pendingMoneyActionKeys.has(
      key
    )
  ){
    return false;
  }

  multiplayer.pendingMoneyActionKeys.add(
    key
  );

  const requestId=
    `${player?.id || save.playerId}:money:${++multiplayer.moneyRequestSeq}:${Date.now()}`;

  const timeoutId=
    setTimeout(
      () => {

        const pending=
          multiplayer.pendingMoneyRequests.get(
            requestId
          );

        if(
          !pending
        ){
          return;
        }

        multiplayer.pendingMoneyRequests.delete(
          requestId
        );

        multiplayer.pendingMoneyActionKeys.delete(
          key
        );

        onDenied?.(
          "공용 돈 동기화 응답이 늦어 구매를 취소했습니다."
        );

        refreshSharedMoneyUi();

      },
      4200
    );

  multiplayer.pendingMoneyRequests.set(
    requestId,
    {
      actionKey:key,
      cost,
      onApproved,
      onDenied,
      timeoutId
    }
  );

  const sendRequest=
    () => {

      if(
        !multiplayer.active ||
        multiplayer.isHost
      ){
        return;
      }

      sendRoomEvent(
        "money_spend_request",
        {
          requestId,
          playerId:
            player?.id ||
            save.playerId,
          cost,
          actionKey:key
        },
        {
          silent:true
        }
      );

    };

  sendRequest();

  setTimeout(
    sendRequest,
    700
  );

  return true;

}

function sendMultiplayerPing(){
  if(
    !multiplayer.active ||
    !multiplayer.channel ||
    multiplayer.isHost ||
    !multiplayer.hostId
  ){
    return;
  }

  const token=
    `${save.playerId}:${Date.now()}:${Math.random().toString(36).slice(2,7)}`;

  multiplayer.pendingPings.set(token,performance.now());

  if(multiplayer.pendingPings.size>12){
    const oldest=multiplayer.pendingPings.keys().next().value;
    multiplayer.pendingPings.delete(oldest);
  }

  sendRoomEvent("ping",{
    from:save.playerId,
    to:multiplayer.hostId,
    token
  },{silent:true});
}

function handleMultiplayerPong(payload){
  if(payload?.to!==save.playerId || !payload?.token) return;

  if(
    multiplayer.hostId &&
    payload?.from &&
    payload.from!==multiplayer.hostId
  ){
    return;
  }

  const started=multiplayer.pendingPings.get(payload.token);
  if(started==null) return;

  multiplayer.pendingPings.delete(payload.token);
  multiplayer.lastPongAt=performance.now();

  const rtt=Math.max(0,performance.now()-started);
  const previous=multiplayer.latencyMs||rtt;
  const delta=Math.abs(rtt-previous);

  multiplayer.latencyMs=
    multiplayer.latencyMs
      ? lerp(multiplayer.latencyMs,rtt,.24)
      : rtt;

  multiplayer.jitterMs=
    multiplayer.jitterMs
      ? lerp(multiplayer.jitterMs,delta,.22)
      : delta;
}

function normalizeRoomCode(code){
  return String(code||"").trim().toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,6);
}

async function leaveMultiplayer(){
  const oldCode=multiplayer.roomCode;

  if(sbClient && oldCode){
    try{
      await sbClient.rpc("lw_leave_room",{
        p_room_code:oldCode,
        p_player_id:save.playerId
      });
    }catch(error){
      console.warn("방 나가기 RPC 오류",error);
    }
  }

  if(multiplayer.channel){
    try{await removeLastWaveRealtimeChannel(multiplayer.channel);}catch{}
  }

  clearRealtimeReconnect();
  multiplayer.active=false;
  multiplayer.connectionState="offline";
  multiplayer.roomCode="";
  multiplayer.channel=null;
  multiplayer.members.clear();
  multiplayer.remoteInputs.clear();
  multiplayer.pendingPings.clear();
  multiplayer.hostId=null;
  multiplayer.isHost=false;
  multiplayer.publicRoom=false;
  multiplayer.starting=false;
  multiplayer.sendFailures=0;
  multiplayer.lastInputSignature="";
  multiplayer.lastSnapshotAt=0;
  multiplayer.lastPacketAt=0;
  multiplayer.lastPongAt=0;
  multiplayer.hostSessionId=null;
  multiplayer.connectionStartedAt=0;
  multiplayer.connectedAt=0;
  multiplayer.lastPresenceAt=0;
  multiplayer.networkBackoffUntil=0;
  multiplayer.lastReconnectReason="";
  multiplayer.localLoadoutRevision=0;
  multiplayer.lastLoadoutAck=0;
  clearTimeout(multiplayer.loadoutDebounceTimer);
  multiplayer.loadoutDebounceTimer=0;
  multiplayer.fullSnapshotTimer=0;
  multiplayer.projectileSyncTimer=0;
  multiplayer.loadoutRosterTimer=0;
  multiplayer.frameSeq=0;
  multiplayer.lastFrameSeq=-1;
  multiplayer.projectileSeq=0;
  multiplayer.lastProjectileSeq=-1;
  multiplayer.loadoutByPlayerId.clear();
  multiplayer.clientEnemyFrameMap.clear();
  multiplayer.clientEnemyPruneAt=0;

  for(
    const pending of
    multiplayer.pendingMoneyRequests.values()
  ){
    clearTimeout(
      pending.timeoutId
    );
  }

  multiplayer.pendingMoneyRequests.clear();
  multiplayer.pendingMoneyActionKeys.clear();
  multiplayer.processedMoneyRequests.clear();
  multiplayer.moneyRequestSeq=0;
  multiplayer.levelUpPauseOwners.clear();
  multiplayer.levelUpPaused=false;
}

function syncMembers(){
  if(!multiplayer.channel) return;

  markMultiplayerPacket();
  multiplayer.lastPresenceAt=
    performance.now();

  const presenceState=
    multiplayer.channel.presenceState();

  const uniqueMembers=
    new Map();

  for(
    const values of
    Object.values(presenceState)
  ){
    for(
      const member of values
    ){
      if(
        !member?.playerId
      ){
        continue;
      }

      const existing=
        uniqueMembers.get(
          member.playerId
        );

      if(
        !existing
      ){
        uniqueMembers.set(
          member.playerId,
          member
        );

        continue;
      }

      /*
        같은 플레이어가 재접속할 때 Presence가 잠깐 두 개 보일 수 있다.
        예전 연결이 아니라 가장 최근 connectionStartedAt을 우선한다.
      */
      const existingConnection=
        Number(
          existing.connectionStartedAt
        ) ||
        0;

      const incomingConnection=
        Number(
          member.connectionStartedAt
        ) ||
        0;

      if(
        incomingConnection>=
        existingConnection
      ){
        uniqueMembers.set(
          member.playerId,
          member
        );
      }
    }
  }

  const orderedMembers=
    [
      ...uniqueMembers.values()
    ]
      .sort(
        (
          a,
          b
        ) =>
          (
            Number(a.joinedAt) ||
            0
          )-
          (
            Number(b.joinedAt) ||
            0
          ) ||
          String(
            a.playerId
          ).localeCompare(
            String(
              b.playerId
            )
          )
      );

  const list=
    orderedMembers.slice(
      0,
      MULTIPLAYER_MAX_PLAYERS
    );

  /*
    DB/RPC 설정이 잘못되어 5번째 연결이 잠깐 들어오더라도
    Presence 레벨에서 4명 제한을 한 번 더 강제한다.
  */
  if(
    orderedMembers.length>
      MULTIPLAYER_MAX_PLAYERS &&
    !list.some(
      member =>
        member.playerId===
          save.playerId
    )
  ){
    showMessage(
      "방 인원 초과",
      "멀티플레이는 최대 4명까지 참가할 수 있습니다."
    );

    setTimeout(
      async () => {

        if(
          multiplayer.active
        ){
          await leaveMultiplayer();

          hideOverlay(
            ui.lobby
          );

          showOverlay(
            ui.multiMenu
          );
        }

      },
      0
    );

    return;
  }

  multiplayer.members.clear();

  for(
    const member of list
  ){
    multiplayer.members.set(
      member.playerId,
      member
    );
  }

  if(
    multiplayer.isHost &&
    multiplayer.levelUpPauseOwners.size
  ){
    let changed=
      false;

    for(
      const ownerId of
      [
        ...multiplayer.levelUpPauseOwners
      ]
    ){
      if(
        ownerId!==
          save.playerId &&
        !multiplayer.members.has(
          ownerId
        )
      ){
        multiplayer.levelUpPauseOwners.delete(
          ownerId
        );
        changed=
          true;
      }
    }

    if(
      changed
    ){
      broadcastLevelUpPauseState();
    }
  }

  const previousHostId=
    multiplayer.hostId;

  const previousHostSessionId=
    multiplayer.hostSessionId;

  const wasHost=
    multiplayer.isHost;

  const currentHostMember=
    previousHostId
      ?
      multiplayer.members.get(
        previousHostId
      )
      :
      null;

  /*
    playerId가 같아도 sessionId가 바뀌면 새 Realtime 연결이다.
    이전 호스트의 끊긴 연결을 새 연결이 무조건 되찾지 않도록 한다.
  */
  const sameHostConnection=
    Boolean(
      currentHostMember
    ) &&
    (
      !previousHostSessionId ||
      !currentHostMember.sessionId ||
      currentHostMember.sessionId===
        previousHostSessionId
    );

  if(
    !sameHostConnection
  ){
    /*
      방을 최초 생성한 연결의 hostClaim을 우선한다.
      이미 존재하던 호스트 연결이 사라진 뒤 재접속한 동일 플레이어는
      후보에서 한 번 제외해 split-brain을 막는다.
    */
    const claimedHost=
      list.find(
        member =>
          member.hostClaim===
            true &&
          (
            !previousHostId ||
            member.playerId!==
              previousHostId
          )
      );

    let candidates=
      previousHostId
        ?
        list.filter(
          member =>
            member.playerId!==
            previousHostId
        )
        :
        [
          ...list
        ];

    if(
      !candidates.length
    ){
      candidates=
        [
          ...list
        ];
    }

    const candidate=
      claimedHost ||
      candidates[0] ||
      null;

    multiplayer.hostId=
      candidate?.playerId ||
      save.playerId;

    multiplayer.hostSessionId=
      candidate?.sessionId ||
      (
        multiplayer.hostId===
          save.playerId
          ?
          multiplayer.sessionId
          :
          null
      );

  }else if(
    !multiplayer.hostSessionId &&
    currentHostMember?.sessionId
  ){
    multiplayer.hostSessionId=
      currentHostMember.sessionId;
  }

  multiplayer.isHost=
    multiplayer.hostId===
      save.playerId &&
    (
      !multiplayer.hostSessionId ||
      multiplayer.hostSessionId===
        multiplayer.sessionId
    );

  const hostChanged=
    previousHostId!==
      multiplayer.hostId ||
    previousHostSessionId!==
      multiplayer.hostSessionId;

  if(
    hostChanged
  ){
    /*
      v71: 이전 호스트가 관리자 패널을 연 상태에서 이탈하면
      admin_pause=false 패킷이 오지 않을 수 있다.
      호스트 세대가 바뀌는 순간 동기화 관리자 일시정지를 해제해
      남은 참가자가 영구 정지 상태에 갇히지 않게 한다.
    */
    if(
      multiplayer.adminPaused
    ){
      multiplayer.adminPaused=
        false;

      if(
        ui.pauseMenu.style.display!==
          "flex" &&
        ui.adminPanel.style.display!==
          "flex" &&
        ui.adminLogin.style.display!==
          "flex"
      ){
        paused=
          false;
      }
    }

    multiplayer.hostChangedAt=
      performance.now();

    multiplayer.snapshotTimer=
      0;

    multiplayer.fullSnapshotTimer=
      0;

    multiplayer.projectileSyncTimer=
      0;

    multiplayer.loadoutRosterTimer=
      0;

    if(
      state==="playing"
    ){
      if(
        multiplayer.isHost &&
        !wasHost
      ){
        multiplayer.connectionState=
          "호스트 승계";

        showMessage(
          "호스트 자동 승계",
          "마지막 동기화 상태에서 게임을 이어갑니다.",
          1.6
        );

        sendCriticalRoomEvent(
          "host_changed",
          {
            hostId:
              save.playerId,

            hostSessionId:
              multiplayer.sessionId
          }
        );

      }else{
        multiplayer.connectionState=
          "호스트 변경";
      }
    }
  }

  renderLobby();

  if(
    state==="playing" ||
    state==="waveComplete"
  ){
    ensureMultiplayerPlayers();
  }
}

function renderLobby(){
  ui.roomCodeText.textContent=multiplayer.roomCode || "------";
  ui.lobbyPlayers.innerHTML="";

  const members=[...multiplayer.members.values()];

  if(!members.length){
    const localProfile=getProfileStats();

    members.push({
      playerId:save.playerId,
      nickname:save.nickname,
      job:save.selectedJob,
      prestige:save.prestige || 0,
      joinedAt:multiplayer.joinedAt,
      profileLevel:localProfile.level,
      bestWave:save.bestWave||0,
      bestScore:save.bestScore||0,
      totalRuns:localProfile.runs,
      totalKills:localProfile.kills
    });
  }

  for(const member of members){
    const row=document.createElement("div");
    row.className="lobby-player";

    const main=document.createElement("div");
    main.className="lobby-player-main";

    const left=document.createElement("b");
    left.textContent=`${member.playerId===multiplayer.hostId ? "👑 " : ""}${member.nickname || "SURVIVOR"}`;

    const meta=document.createElement("span");
    meta.className="lobby-player-meta";
    meta.textContent=
      `${JOBS[member.job]?.name || member.job || "군인"} · 환생 ★${Math.max(0,Math.floor(Number(member.prestige)||0))}`+
      ` · 플레이 ${formatNumber(member.totalRuns||0)}회 · 누적 처치 ${formatNumber(member.totalKills||0)}`;

    main.append(left,meta);

    const right=document.createElement("div");
    right.className="lobby-player-side";
    right.innerHTML=
      `<div>LV. ${Math.max(1,Math.floor(Number(member.profileLevel)||1))}</div>`+
      `<div>최고 W${Math.max(0,Math.floor(Number(member.bestWave)||0))} · ${formatNumber(member.bestScore||0)}점</div>`;

    row.append(main,right);
    ui.lobbyPlayers.append(row);
  }

  ui.lobbyStatus.textContent=
    `${multiplayer.publicRoom ? "공개 방" : "비공개 방"} · ${members.length}/${MULTIPLAYER_MAX_PLAYERS} · ${multiplayer.isHost ? "내가 방장" : "방장 대기 중"}`+
    ` · 연결 ${multiplayer.connectionState||"안정"} · 지연 ${Math.round(multiplayer.latencyMs||0)}ms`+
    ` · 변동 ${Math.round(multiplayer.jitterMs||0)}ms`;

  const roomStartButton=$("roomStartButton");
  roomStartButton.disabled=!multiplayer.isHost || multiplayer.starting;
  roomStartButton.textContent=
    multiplayer.isHost
      ? (multiplayer.starting ? "시작 중..." : "게임 시작")
      : "방장만 시작 가능";
}


function clearRealtimeReconnect(){
  clearTimeout(multiplayer.reconnectTimer);
  multiplayer.reconnectTimer=null;
  multiplayer.reconnecting=false;
}

function scheduleRealtimeReconnect(
  reason="연결 끊김"
){
  if(
    !multiplayer.active ||
    !multiplayer.roomCode ||
    multiplayer.reconnecting
  ){
    return;
  }

  if(
    navigator.onLine===
      false
  ){
    multiplayer.connectionState=
      "오프라인";

    multiplayer.lastReconnectReason=
      reason;

    return;
  }

  multiplayer.reconnecting=
    true;

  multiplayer.connectionState=
    "재연결 중";

  multiplayer.lastReconnectReason=
    reason;

  multiplayer.reconnectAttempts++;

  const exponent=
    Math.min(
      multiplayer.reconnectAttempts-1,
      6
    );

  const baseDelay=
    Math.min(
      MULTI_RECONNECT_MAX_DELAY,
      MULTI_RECONNECT_BASE_DELAY*
      Math.pow(
        1.75,
        exponent
      )
    );

  const delay=
    Math.round(
      baseDelay*
      (
        .85+
        Math.random()*
        .30
      )
    );

  showMessage(
    "멀티 연결 복구 중",
    `${reason} · 자동 재연결을 준비합니다.`,
    1.8
  );

  clearTimeout(
    multiplayer.reconnectTimer
  );

  multiplayer.reconnectTimer=
    setTimeout(
      async () => {

        if(
          !multiplayer.active
        ){
          multiplayer.reconnecting=
            false;

          return;
        }

        try{
          /*
            v85:
            실제 재연결이 끝날 때까지 reconnecting=true를 유지하여
            timeout / CLOSED / CHANNEL_ERROR가 동시에
            여러 재접속을 만들지 못하게 한다.
          */
          await connectRealtimeRoom(
            multiplayer.roomCode,
            {
              isPublic:
                multiplayer.publicRoom,

              forceHost:
                false,

              reconnect:
                true
            }
          );

          multiplayer.reconnecting=
            false;

          multiplayer.connectionState=
            "안정";

          multiplayer.lastReconnectReason=
            "";

          multiplayer.snapshotTimeoutStrikes=
            0;

          multiplayer.packetTimeoutStrikes=
            0;

          multiplayer.inFlightEvents.clear();

          showMessage(
            "멀티 연결 복구 완료"
          );

        }catch(error){

          multiplayer.reconnecting=
            false;

          console.warn(
            "멀티 재연결 실패",
            error
          );

          scheduleRealtimeReconnect(
            error?.message ||
            "재연결 실패"
          );
        }

      },
      delay
    );
}

function isCurrentHostPayload(
  payload
){

  const sender=
    payload?.__lw?.sender;

  const senderSession=
    payload?.__lw?.sessionId;

  if(
    multiplayer.hostId &&
    sender &&
    sender!==
      multiplayer.hostId
  ){
    return false;
  }

  if(
    multiplayer.hostSessionId &&
    senderSession &&
    senderSession!==
      multiplayer.hostSessionId
  ){
    return false;
  }

  return true;

}

async function connectRealtimeRoom(code,{isPublic=false,forceHost=false,reconnect=false}={}){
  requireOnline();

  const cleanCode=normalizeRoomCode(code);
  if(cleanCode.length!==6) throw new Error("올바른 6자리 방 코드가 아닙니다.");

  const previousChannel=multiplayer.channel;
  const previousJoinedAt=multiplayer.joinedAt||Date.now();
  const previousHostId=multiplayer.hostId;
  const previousHostSessionId=multiplayer.hostSessionId;

  multiplayer.channel=null;

  if(previousChannel){
    try{
      await removeLastWaveRealtimeChannel(previousChannel);
    }catch{}
  }

  /*
    Realtime 재접속마다 새 sessionId를 사용한다.
    playerId만으로 호스트 권한을 판단하면 끊긴 이전 호스트와
    재접속한 새 연결이 동시에 호스트가 될 수 있다.
  */
  multiplayer.sessionId=createId();
  multiplayer.connectionStartedAt=Date.now();

  multiplayer.active=true;
  multiplayer.roomCode=cleanCode;
  multiplayer.publicRoom=isPublic;
  multiplayer.joinedAt=reconnect?previousJoinedAt:Date.now();

  if(!reconnect){
    multiplayer.members.clear();
    multiplayer.remoteInputs.clear();
    multiplayer.shopReady.clear();
    multiplayer.lastInputSeq.clear();
    multiplayer.seenCriticalEvents.clear();
    multiplayer.pendingPings.clear();
    multiplayer.lastSnapshotSeq=-1;
    multiplayer.snapshotSeq=0;
    multiplayer.lastFrameSeq=-1;
    multiplayer.frameSeq=0;
    multiplayer.lastProjectileSeq=-1;
    multiplayer.projectileSeq=0;
    multiplayer.fullSnapshotTimer=0;
    multiplayer.projectileSyncTimer=0;
    multiplayer.loadoutRosterTimer=0;
    multiplayer.sendFailures=0;
    multiplayer.inFlightEvents.clear();
    multiplayer.enemyFrameCursor=0;
    multiplayer.pendingRemovedEnemyIds.clear();
    multiplayer.clientEnemyFrameMap.clear();
    multiplayer.clientEnemyPruneAt=0;
    multiplayer.snapshotTimeoutStrikes=0;
    multiplayer.packetTimeoutStrikes=0;
    multiplayer.lastSnapshotTimeoutCheckAt=0;
    multiplayer.lastPacketTimeoutCheckAt=0;
    multiplayer.lastInputSignature="";
    multiplayer.lastInputSentAt=0;
    multiplayer.jitterMs=0;
    multiplayer.localLoadoutRevision=0;
    multiplayer.lastLoadoutAck=0;
  }

  multiplayer.heartbeatTimer=0;
  multiplayer.pingTimer=.35;
  multiplayer.connectionState=reconnect?"재연결 중":"연결 중";

  if(
    forceHost &&
    !reconnect
  ){
    multiplayer.hostId=
      save.playerId;

    multiplayer.hostSessionId=
      multiplayer.sessionId;

    multiplayer.isHost=
      true;

    multiplayer.hostElectionLockedUntil=
      0;

  }else if(
    reconnect
  ){
    /*
      이전에 알고 있던 호스트 정보를 잠시 유지하되,
      재접속한 내 연결은 자동으로 호스트라고 가정하지 않는다.
    */
    multiplayer.hostId=
      previousHostId;

    multiplayer.hostSessionId=
      previousHostSessionId;

    multiplayer.isHost=
      false;

    multiplayer.hostElectionLockedUntil=
      performance.now()+1200;

  }else{
    multiplayer.hostId=
      null;

    multiplayer.hostSessionId=
      null;

    multiplayer.isHost=
      false;

    multiplayer.hostElectionLockedUntil=
      performance.now()+1600;
  }

  const presenceKey=`${save.playerId}-${multiplayer.sessionId.slice(0,8)}-${Math.random().toString(36).slice(2,7)}`;

  const channel=createLastWaveRealtimeChannel(`last-wave-room-${cleanCode}`,{
    config:{
      presence:{key:presenceKey},
      broadcast:{self:false,ack:false}
    }
  });

  multiplayer.channel=channel;

  channel.on("presence",{event:"sync"},syncMembers);
  channel.on("presence",{event:"join"},syncMembers);
  channel.on("presence",{event:"leave"},syncMembers);

  channel.on("broadcast",{event:"input"},({payload})=>{
    acceptRemoteInputPacket(payload);
  });

  channel.on("broadcast",{event:"money_spend_request"},({payload})=>{
    if(
      !multiplayer.isHost ||
      !payload
    ){
      return;
    }

    const sender=
      payload?.__lw?.sender;

    const requestId=
      String(
        payload.requestId ||
        ""
      );

    const playerId=
      String(
        payload.playerId ||
        ""
      );

    const cost=
      Math.max(
        0,
        Math.floor(
          Number(
            payload.cost
          ) ||
          0
        )
      );

    if(
      !sender ||
      !requestId ||
      playerId!==
        sender ||
      cost<=0 ||
      cost>
        100000000
    ){
      return;
    }

    const previous=
      multiplayer.processedMoneyRequests.get(
        requestId
      );

    if(
      previous
    ){
      sendRoomEvent(
        "money_spend_result",
        {
          ...previous,
          to:sender,
          requestId
        },
        {
          silent:true
        }
      );
      return;
    }

    const approved=
      money>=
      cost;

    if(
      approved
    ){
      money-=
        cost;
    }

    const result={
      approved,
      money,
      cost,
      actionKey:
        String(
          payload.actionKey ||
          ""
        )
    };

    rememberProcessedMoneyRequest(
      requestId,
      result
    );

    sendRoomEvent(
      "money_spend_result",
      {
        ...result,
        to:sender,
        requestId
      },
      {
        silent:true
      }
    );

    broadcastSharedMoney(
      approved
        ?
        "purchase"
        :
        "purchase_denied"
    );

    refreshSharedMoneyUi();
  });

  channel.on("broadcast",{event:"money_spend_result"},({payload})=>{
    if(
      !payload ||
      payload.to!==
        (
          player?.id ||
          save.playerId
        )
    ){
      return;
    }

    const requestId=
      String(
        payload.requestId ||
        ""
      );

    const pending=
      multiplayer.pendingMoneyRequests.get(
        requestId
      );

    if(
      !pending
    ){
      return;
    }

    clearTimeout(
      pending.timeoutId
    );

    multiplayer.pendingMoneyRequests.delete(
      requestId
    );

    multiplayer.pendingMoneyActionKeys.delete(
      pending.actionKey
    );

    if(
      Number.isFinite(
        Number(
          payload.money
        )
      )
    ){
      money=
        Number(
          payload.money
        );
    }

    refreshSharedMoneyUi();

    if(
      payload.approved
    ){
      pending.onApproved?.();
    }else{
      pending.onDenied?.(
        "공용 돈이 부족합니다."
      );
    }
  });

  channel.on("broadcast",{event:"money_sync"},({payload})=>{
    if(
      !payload ||
      !isCurrentHostPayload(
        payload
      ) ||
      multiplayer.isHost
    ){
      return;
    }

    const nextMoney=
      Number(
        payload.money
      );

    if(
      !Number.isFinite(
        nextMoney
      )
    ){
      return;
    }

    money=
      nextMoney;

    refreshSharedMoneyUi();
  });

  channel.on("broadcast",{event:"loadout_update"},({payload})=>{
    if(
      !multiplayer.isHost ||
      !payload
    ){
      return;
    }

    const sender=
      payload?.__lw?.sender;

    const senderSession=
      payload?.__lw?.sessionId;

    if(
      !sender ||
      payload.playerId!==
        sender ||
      sender===
        save.playerId
    ){
      return;
    }

    const member=
      multiplayer.members.get(
        sender
      );

    if(
      member?.sessionId &&
      senderSession &&
      member.sessionId!==
        senderSession
    ){
      return;
    }

    let target=
      players.get(
        sender
      );

    /*
      Presence는 들어왔지만 players Map 생성 전일 수 있다.
      기존에는 이 경우 친구의 장비 변경을 버려 기본 장비가 남았다.
    */
    if(
      !target
    ){
      const member=
        multiplayer.members.get(
          sender
        );

      target=
        createPlayer(
          sender,
          member?.nickname ||
            "SURVIVOR",
          member?.job ||
            "soldier",
          false,
          member?.prestige ||
            0
        );

      target.gender=
        member?.gender ||
        target.gender;

      players.set(
        sender,
        target
      );
    }

    const revision=
      Math.max(
        0,
        Math.floor(
          Number(
            payload.loadoutRevision
          ) ||
          0
        )
      );

    const currentRevision=
      Math.max(
        0,
        Math.floor(
          Number(
            target._loadoutRevision
          ) ||
          0
        )
      );

    if(
      revision &&
      revision<
        currentRevision
    ){
      return;
    }

    applyMultiplayerLoadout(
      target,
      payload
    );

    multiplayer.snapshotTimer=
      0;

    sendRoomEvent(
      "loadout_ack",
      {
        to:
          sender,

        revision:
          target._loadoutRevision ||
          revision
      },
      {
        silent:
          true
      }
    );

    sendLoadoutRoster();
  });

  channel.on("broadcast",{event:"loadout_ack"},({payload})=>{
    if(
      !payload ||
      payload.to!==
        save.playerId
    ){
      return;
    }

    if(
      multiplayer.hostId &&
      payload?.__lw?.sender &&
      payload.__lw.sender!==
        multiplayer.hostId
    ){
      return;
    }

    multiplayer.lastLoadoutAck=
      Math.max(
        multiplayer.lastLoadoutAck,
        Math.floor(
          Number(
            payload.revision
          ) ||
          0
        )
      );
  });

  channel.on("broadcast",{event:"ping"},({payload})=>{
    if(!multiplayer.isHost) return;
    if(!payload || payload.to!==save.playerId || !payload.token) return;
    markMultiplayerPacket();
    sendRoomEvent("pong",{
      from:save.playerId,
      to:payload.from,
      token:payload.token
    },{silent:true});
  });

  channel.on("broadcast",{event:"pong"},({payload})=>{
    markMultiplayerPacket();
    handleMultiplayerPong(payload);
  });

  channel.on("broadcast",{event:"host_changed"},({payload})=>{
    if(!acceptCriticalPayload(payload)) return;
    if(!payload?.hostId) return;

    const member=
      multiplayer.members.get(
        payload.hostId
      );

    if(
      member &&
      payload.hostSessionId &&
      member.sessionId &&
      member.sessionId!==
        payload.hostSessionId
    ){
      return;
    }

    multiplayer.hostId=
      payload.hostId;

    multiplayer.hostSessionId=
      payload.hostSessionId ||
      member?.sessionId ||
      null;

    multiplayer.isHost=
      multiplayer.hostId===
        save.playerId &&
      (
        !multiplayer.hostSessionId ||
        multiplayer.hostSessionId===
          multiplayer.sessionId
      );

    multiplayer.hostChangedAt=
      performance.now();

    multiplayer.snapshotTimer=
      0;

    multiplayer.fullSnapshotTimer=
      0;

    multiplayer.projectileSyncTimer=
      0;

    multiplayer.loadoutRosterTimer=
      0;

    renderLobby();
  });

  channel.on("broadcast",{event:"auto_used"},()=>{
    multiplayer.teamUsedAuto=true;
  });

  channel.on("broadcast",{event:"admin_used"},()=>{
    multiplayer.teamAdminUsed=true;
  });

  channel.on("broadcast",{event:"levelup_pause_request"},({payload})=>{
    if(
      !multiplayer.isHost ||
      !payload
    ){
      return;
    }

    const sender=
      payload?.__lw?.sender;

    if(
      !sender ||
      payload.playerId!==
        sender
    ){
      return;
    }

    if(
      payload.paused
    ){
      multiplayer.levelUpPauseOwners.add(
        sender
      );
    }else{
      multiplayer.levelUpPauseOwners.delete(
        sender
      );
    }

    broadcastLevelUpPauseState();
  });

  channel.on("broadcast",{event:"levelup_pause"},({payload})=>{
    if(
      !payload ||
      !isCurrentHostPayload(
        payload
      ) ||
      multiplayer.isHost
    ){
      return;
    }

    multiplayer.levelUpPauseOwners=
      new Set(
        Array.isArray(
          payload.owners
        )
          ?
          payload.owners
          :
          []
      );

    multiplayer.levelUpPaused=
      Boolean(
        payload.paused
      ) ||
      multiplayer.levelUpPauseOwners.size>
        0;

    updatePausedFromMultiplayerLocks();
  });

  channel.on("broadcast",{event:"level_up_offer"},({payload})=>{
    if(
      !payload ||
      !acceptCriticalPayload(
        payload
      ) ||
      !isCurrentHostPayload(
        payload
      ) ||
      payload.to!==
        (
          player?.id ||
          save.playerId
        )
    ){
      return;
    }

    const count=
      Math.max(
        1,
        Math.floor(
          Number(
            payload.count
          ) ||
          1
        )
      );

    pendingLevelUps+=
      count;

    paused=
      true;

    openLevelUp();
  });

  channel.on("broadcast",{event:"level_up_choice"},({payload})=>{
    if(
      !multiplayer.isHost ||
      !payload ||
      !acceptCriticalPayload(
        payload
      )
    ){
      return;
    }

    const sender=
      payload?.__lw?.sender;

    if(
      !sender ||
      payload.playerId!==
        sender
    ){
      return;
    }

    const upgradeIndex=
      Math.floor(
        Number(
          payload.upgradeIndex
        )
      );

    const upgrade=
      LEVEL_UPGRADES[
        upgradeIndex
      ];

    const target=
      players.get(
        sender
      );

    if(
      !upgrade ||
      !target
    ){
      return;
    }

    upgrade.apply(
      target
    );
  });

  channel.on("broadcast",{event:"admin_pause"},({payload})=>{
    if(
      !payload ||
      !isCurrentHostPayload(
        payload
      ) ||
      multiplayer.isHost
    ){
      return;
    }

    const shouldPause=
      Boolean(
        payload.paused
      );

    multiplayer.adminPaused=
      shouldPause;

    if(
      shouldPause
    ){
      paused=
        true;

      showMessage(
        "호스트 관리자 일시정지",
        "호스트가 관리자 패널을 사용하는 동안 전투가 멈춥니다."
      );

    }else if(
      ui.pauseMenu.style.display!==
        "flex"
    ){
      paused=
        false;
    }

  });

  channel.on("broadcast",{event:"start_game"},({payload})=>{
    if(!acceptCriticalPayload(payload)) return;
    if(!isCurrentHostPayload(payload)) return;
    updateMultiplayerLatency(payload);
    if(multiplayer.isHost || multiplayer.starting) return;
    multiplayer.starting=true;
    gameMode="multi";
    startRun("multi");
    if(payload?.clock!=null) gameClockMinutes=payload.clock;
    if(payload?.money!=null) money=Number(payload.money)||0;
    refreshSharedMoneyUi();
    multiplayer.starting=false;
  });

  channel.on("broadcast",{event:"world_frame"},({payload})=>{
    if(!payload) return;
    if(!isCurrentHostPayload(payload)) return;
    if(multiplayer.isHost) return;

    const seq=
      Number(
        payload.frameSeq
      ) ||
      0;

    if(
      seq &&
      seq<=
        multiplayer.lastFrameSeq
    ){
      return;
    }

    if(
      seq
    ){
      multiplayer.lastFrameSeq=
        seq;
    }

    updateMultiplayerLatency(
      payload
    );

    multiplayer.lastSnapshotAt=
      performance.now();

    applyWorldFrame(
      payload
    );
  });

  channel.on("broadcast",{event:"projectiles"},({payload})=>{
    if(!payload) return;
    if(!isCurrentHostPayload(payload)) return;
    if(multiplayer.isHost) return;

    const seq=
      Number(
        payload.projectileSeq
      ) ||
      0;

    if(
      seq &&
      seq<=
        multiplayer.lastProjectileSeq
    ){
      return;
    }

    if(
      seq
    ){
      multiplayer.lastProjectileSeq=
        seq;
    }

    markMultiplayerPacket();

    applyProjectileFrame(
      payload
    );
  });

  channel.on("broadcast",{event:"loadout_roster"},({payload})=>{
    if(!payload) return;
    if(!isCurrentHostPayload(payload)) return;
    if(multiplayer.isHost) return;

    markMultiplayerPacket();

    applyLoadoutRoster(
      payload
    );
  });

  channel.on("broadcast",{event:"snapshot"},({payload})=>{
    if(!payload) return;
    if(!isCurrentHostPayload(payload)) return;
    if(multiplayer.isHost) return;

    const seq=Number(payload.snapshotSeq)||0;
    if(seq&&seq<=multiplayer.lastSnapshotSeq) return;
    if(seq) multiplayer.lastSnapshotSeq=seq;
    updateMultiplayerLatency(payload);
    multiplayer.lastSnapshotAt=performance.now();
    applyWorldSnapshot(payload);
  });

  channel.on("broadcast",{event:"wave_complete"},({payload})=>{
    if(!acceptCriticalPayload(payload)) return;
    if(!isCurrentHostPayload(payload)) return;
    updateMultiplayerLatency(payload);
    if(multiplayer.isHost) return;
    state="waveComplete";
    if(payload){wave=payload.wave??wave;score=payload.score??score;money=payload.money??money;}
    setTimeout(openShop,80);
  });

  channel.on("broadcast",{event:"next_wave"},({payload})=>{
    if(!acceptCriticalPayload(payload)) return;
    if(!isCurrentHostPayload(payload)) return;
    updateMultiplayerLatency(payload);
    if(multiplayer.isHost) return;
    hideOverlay(ui.shop);
    startWave();
  });

  channel.on("broadcast",{event:"game_over"},({payload})=>{
    if(!acceptCriticalPayload(payload)) return;
    if(!isCurrentHostPayload(payload)) return;
    updateMultiplayerLatency(payload);
    if(!runEnded) finishRun();
  });

  await new Promise((resolve,reject)=>{
    channel.subscribe(async status=>{
      if(status==="SUBSCRIBED"){
        multiplayer.connectionState="안정";
        multiplayer.connectedAt=performance.now();
        clearRealtimeReconnect();
        try{
          const profile=getProfileStats();

          await channel.track({
            playerId:save.playerId,
            sessionId:multiplayer.sessionId,
            connectionStartedAt:multiplayer.connectionStartedAt,
            hostClaim:Boolean(forceHost && !reconnect),
            nickname:save.nickname,
            job:save.selectedJob,
            gender:save.gender,
            prestige:Math.max(0,Math.floor(Number(save.prestige)||0)),
            petIds:
              player
                ?
                getOwnerEquippedPets(
                  player
                )
                :
                [
                  "drone"
                ],

            petId:
              player?.petId ||
              "drone",
            joinedAt:multiplayer.joinedAt,
            profileLevel:profile.level,
            bestWave:save.bestWave||0,
            bestScore:save.bestScore||0,
            totalRuns:profile.runs,
            totalKills:profile.kills
          });
          multiplayer.heartbeatTimer=0;
          multiplayer.pingTimer=.35;
          multiplayer.inputTimer=0;
          multiplayer.sendFailures=0;
          multiplayer.snapshotTimeoutStrikes=0;
          multiplayer.packetTimeoutStrikes=0;
          multiplayer.lastSnapshotTimeoutCheckAt=0;
          multiplayer.lastPacketTimeoutCheckAt=0;
          multiplayer.inFlightEvents.clear();
          multiplayer.enemyFrameCursor=0;
          multiplayer.pendingRemovedEnemyIds.clear();
          multiplayer.clientEnemyFrameMap.clear();
          multiplayer.clientEnemyPruneAt=0;
          multiplayer.lastSnapshotAt=performance.now();
          markMultiplayerPacket();
          syncMembers();
          sendMultiplayerInput(true);
          sendMultiplayerLoadout(true);

          if(
            multiplayer.isHost
          ){
            multiplayer.snapshotTimer=0;
            multiplayer.fullSnapshotTimer=0;
            multiplayer.projectileSyncTimer=0;
            multiplayer.loadoutRosterTimer=0;
          }

          resolve();
        }catch(error){reject(error);}
      }else if(status==="CHANNEL_ERROR" || status==="TIMED_OUT"){
        multiplayer.connectionState=status==="TIMED_OUT"?"시간 초과":"연결 오류";
        reject(new Error(reconnect?"실시간 방 재연결에 실패했습니다.":"실시간 방 연결에 실패했습니다."));
        setTimeout(()=>scheduleRealtimeReconnect(status),0);
      }else if(
        status==="CLOSED" &&
        multiplayer.active &&
        multiplayer.channel===channel
      ){
        multiplayer.connectionState="끊김";
        setTimeout(()=>scheduleRealtimeReconnect("WebSocket 연결 종료"),0);
      }
    });
  });

  hideOverlay(ui.multiMenu);

  /*
    기존 코드는 재접속 성공 때도 무조건 로비를 열었다.
    전투 중 잠깐 재접속만 발생해도 게임 화면 위에 로비가 떠서
    사용자는 게임이 끊긴 것으로 느낄 수 있었다.
  */
  if(
    reconnect &&
    (
      state==="playing" ||
      state==="waveComplete"
    )
  ){
    hideOverlay(
      ui.lobby
    );
  }else{
    showOverlay(
      ui.lobby
    );
  }
}

function ensureMultiplayerPlayers(){
  if(!multiplayer.active) return;

  for(const [id,member] of multiplayer.members){
    if(id===save.playerId) continue;

    if(!players.has(id)){
      const remote=createPlayer(
        id,
        member.nickname||"SURVIVOR",
        member.job||"soldier",
        false,
        Number(
          member.prestige
        )||
        0
      );

      remote.gender=
        member.gender||
        "male";

      remote.petIds=
        Array.isArray(
          member.petIds
        )
          ?
          member.petIds.filter(
            petId =>
              Boolean(
                PETS[
                  petId
                ]
              )
          )
          :
          member.petId
            ?
            [
              member.petId
            ]
            :
            [
              "drone"
            ];

      remote.petId=
        remote.petIds[0]||
        "drone";

      players.set(
        id,
        remote
      );
    }
  }

  for(const [id] of players){
    if(id!==save.playerId && !multiplayer.members.has(id)){
      players.delete(id);
      multiplayer.remoteInputs.delete(id);
    }
  }
}


function networkPlayerFrame(
  p
){

  const weaponId=
    getWeaponId(
      p
    );

  return{
    id:p.id,
    nickname:p.nickname,
    job:p.job,
    gender:p.gender,
    prestige:p.prestige || 0,
    petIds:getOwnerEquippedPets(p),
    petId:p.petId,

    x:Math.round((Number(p.x)||0)*10)/10,
    y:Math.round((Number(p.y)||0)*10)/10,
    angle:Math.round((Number(p.angle)||0)*1000)/1000,

    hp:Math.round((Number(p.hp)||0)*10)/10,
    maxHp:Math.round((Number(p.maxHp)||0)*10)/10,
    shield:Math.round((Number(p.shield)||0)*10)/10,
    maxShield:Math.round((Number(p.maxShield)||0)*10)/10,

    level:p.level,
    xp:p.xp,
    nextXp:p.nextXp,
    kills:p.kills,
    ultimate:p.ultimate,

    dead:p.dead,
    downed:p.downed,

    petX:p.petX,
    petY:p.petY,

    weaponId,
    weaponColorType:
      p.weaponColors?.[
        weaponId
      ] ||
      "power",

    loadoutRevision:
      p._loadoutRevision ||
      0
  };

}

function compactNetworkNumber(
  value,
  precision=10
){
  return Math.round(
    (Number(value)||0)*
    precision
  )/
  precision;
}

function networkEnemyFrame(
  enemy
){

  /*
    v94: 월드 프레임의 대부분을 차지하던 반복 JSON 키를 제거한다.
    배열 순서:
    id,type,x,y,angle,radius,hp,maxHp,color,elite,boss,bossIndex,
    dead,hitFlash,variant,weakBroken,weakHp
  */
  return[
    enemy.id,
    enemy.type,
    compactNetworkNumber(enemy.x),
    compactNetworkNumber(enemy.y),
    compactNetworkNumber(enemy.angle,1000),
    compactNetworkNumber(enemy.radius),
    compactNetworkNumber(enemy.hp),
    compactNetworkNumber(enemy.maxHp),
    enemy.color,
    enemy.elite ? 1 : 0,
    enemy.boss ? 1 : 0,
    enemy.bossIndex ?? null,
    enemy.dead ? 1 : 0,
    compactNetworkNumber(enemy.hitFlash,100),
    enemy.v56Variant ?? null,
    enemy.weakBroken ? 1 : 0,
    compactNetworkNumber(enemy.weakHp)
  ];

}

function decodeNetworkEnemyFrame(
  data
){
  if(!Array.isArray(data)){
    return data;
  }

  const type=
    data[1];

  const fallback=
    ENEMY_TYPES[
      type
    ] ||
    {};

  return{
    id:data[0],
    type,
    name:
      fallback.name ||
      (
        data[10]
          ?
          "감염 보스"
          :
          "감염체"
      ),
    x:data[2],
    y:data[3],
    angle:data[4],
    radius:
      data[5] ??
      fallback.radius ??
      17,
    hp:data[6],
    maxHp:data[7],
    color:
      data[8] ||
      fallback.color ||
      "#60705f",
    elite:Boolean(data[9]),
    boss:Boolean(data[10]),
    bossIndex:data[11],
    dead:Boolean(data[12]),
    hitFlash:data[13],
    v56Variant:data[14],
    weakBroken:Boolean(data[15]),
    weakHp:data[16]
  };
}


function getNetworkEnemyFrameCap(){

  if(
    !multiplayer.active
  ){
    return MAX_ENEMIES;
  }

  const count=
    getMultiplayerPlayerCount();

  if(count>=4){
    return IS_MOBILE
      ?
      24
      :
      34;
  }

  if(count===3){
    return IS_MOBILE
      ?
      28
      :
      40;
  }

  return IS_MOBILE
    ?
    32
    :
    48;

}


function getNetworkEnemyFrameChunk(){

  const alive=
    enemies.filter(
      enemy =>
        enemy &&
        !enemy.dead
    );

  const cap=
    getNetworkEnemyFrameCap();

  if(
    alive.length<=
    cap
  ){
    multiplayer.enemyFrameCursor=
      0;

    return alive;
  }

  /*
    v94: 이전 근거리 우선 방식은 화면 안의 적이 cap보다 많아지면
    배열 앞쪽 적만 계속 보내 뒤쪽 적이 몇 초씩 멈춰 보였다.
    보스/엘리트는 항상 포함하고 일반 적은 순환 전송하여 모든 적이
    일정한 간격으로 갱신되게 한다. 참가자는 수신 사이를 속도로 예측한다.
  */
  const priority=
    alive.filter(
      enemy =>
        enemy.boss ||
        enemy.elite
    );

  const regular=
    alive.filter(
      enemy =>
        !enemy.boss &&
        !enemy.elite
    );

  const result=
    priority.slice(
      0,
      Math.min(
        cap,
        priority.length
      )
    );

  const remaining=
    Math.max(
      0,
      cap-
      result.length
    );

  if(remaining>0&&regular.length){
    const cursor=
      multiplayer.enemyFrameCursor%
      regular.length;

    for(
      let i=0;
      i<remaining&&
      i<regular.length;
      i++
    ){
      result.push(
        regular[
          (
            cursor+
            i
          )%
          regular.length
        ]
      );
    }

    multiplayer.enemyFrameCursor=
      (
        cursor+
        remaining
      )%
      regular.length;
  }

  return result;

}

function consumeRemovedEnemyIds(){

  const ids=
    [
      ...multiplayer.pendingRemovedEnemyIds
    ].slice(
      0,
      80
    );

  for(
    const id
    of ids
  ){
    multiplayer.pendingRemovedEnemyIds.delete(
      id
    );
  }

  return ids;

}

function makeWorldFrame(){

  return{
    frameSeq:
      ++multiplayer.frameSeq,

    serverTime:
      Date.now(),

    wave,
    score,
    money,
    spawnRemaining,

    players:
      [
        ...players.values()
      ].map(
        networkPlayerFrame
      ),

    enemies:
      getNetworkEnemyFrameChunk()
        .map(
          networkEnemyFrame
        ),

    removedEnemyIds:
      consumeRemovedEnemyIds()
  };

}

function sendWorldFrame(){

  if(
    multiplayer.active &&
    multiplayer.isHost
  ){
    const frame=
      makeWorldFrame();

    const now=
      performance.now();

    if(
      now-
      multiplayer.networkMetricAt>
        1000
    ){
      multiplayer.networkMetricAt=
        now;

      try{
        multiplayer.lastWorldFrameBytes=
          new Blob(
            [
              JSON.stringify(
                frame
              )
            ]
          ).size;
      }catch{}
    }

    sendRoomEvent(
      "world_frame",
      frame,
      {
        silent:true
      }
    );
  }

}

function networkVisualBulletSnapshot(
  bullet
){

  return[
    compactNetworkNumber(bullet.x),
    compactNetworkNumber(bullet.y),
    compactNetworkNumber(bullet.vx),
    compactNetworkNumber(bullet.vy),
    compactNetworkNumber(bullet.radius),
    compactNetworkNumber(bullet.life,100),
    bullet.color ||
      "#ffffff"
  ];

}

function networkVisualEnemyBulletSnapshot(
  bullet
){

  return[
    compactNetworkNumber(bullet.x),
    compactNetworkNumber(bullet.y),
    compactNetworkNumber(bullet.vx),
    compactNetworkNumber(bullet.vy),
    compactNetworkNumber(bullet.radius),
    compactNetworkNumber(bullet.life,100)
  ];

}

function makeProjectileFrame(){

  return{
    projectileSeq:
      ++multiplayer.projectileSeq,

    serverTime:
      Date.now(),

    bullets:
      bullets
        .slice(
          -NETWORK_MAX_BULLETS
        )
        .map(
          networkVisualBulletSnapshot
        ),

    enemyBullets:
      enemyBullets
        .slice(
          -NETWORK_MAX_ENEMY_BULLETS
        )
        .map(
          networkVisualEnemyBulletSnapshot
        )
  };

}

function sendProjectileFrame(){

  if(
    multiplayer.active &&
    multiplayer.isHost
  ){
    sendRoomEvent(
      "projectiles",
      makeProjectileFrame(),
      {
        silent:true
      }
    );
  }

}

function makeLoadoutRoster(){

  return{
    players:
      [
        ...players.values()
      ].map(
        p => ({
          playerId:p.id,
          loadoutOwnerId:p.id,
          loadoutRevision:
            p._loadoutRevision ||
            0,

          weaponSlots:
            [
              ...(
                p.weaponSlots ||
                [
                  "pistol"
                ]
              )
            ],

          activeSlot:
            p.activeSlot ||
            0,

          weaponLevels:
            {
              ...(
                p.weaponLevels ||
                {}
              )
            },

          weaponColors:
            {
              ...(
                p.weaponColors ||
                {}
              )
            },

          unlockedEvolutions:
            {
              ...(
                p.unlockedEvolutions ||
                {}
              )
            },

          petIds:
            getOwnerEquippedPets(
              p
            ),

          petId:
            p.petId ||
            null,

          ownedPets:
            [
              ...(
                p.ownedPets ||
                [
                  "drone"
                ]
              )
            ],

          meleeWeapon:
            p.meleeWeapon ||
            "wornSword",

          ownedMelee:
            [
              ...(
                p.ownedMelee ||
                [
                  "wornSword"
                ]
              )
            ]
        })
      )
  };

}

function sendLoadoutRoster(){

  if(
    multiplayer.active &&
    multiplayer.isHost
  ){
    sendRoomEvent(
      "loadout_roster",
      makeLoadoutRoster(),
      {
        silent:true
      }
    );
  }

}

function applyLoadoutRoster(
  payload
){

  const roster=
    Array.isArray(
      payload?.players
    )
      ?
      payload.players
      :
      [];

  for(
    const entry of roster
  ){
    const id=
      entry?.playerId;

    if(
      !id
    ){
      continue;
    }

    let target=
      players.get(
        id
      );

    if(
      !target
    ){
      const member=
        multiplayer.members.get(
          id
        );

      target=
        createPlayer(
          id,
          member?.nickname ||
            "SURVIVOR",
          member?.job ||
            "soldier",
          id===
            save.playerId,
          member?.prestige ||
            0
        );

      players.set(
        id,
        target
      );
    }

    if(
      id===
        save.playerId &&
      !multiplayer.isHost &&
      (
        Number(
          entry.loadoutRevision
        ) ||
        0
      )<
        multiplayer.localLoadoutRevision
    ){
      continue;
    }

    applyMultiplayerLoadout(
      target,
      entry
    );
  }

}

function applyProjectileFrame(
  payload
){

  if(
    Array.isArray(
      payload?.bullets
    )
  ){
    bullets.length=
      0;

    for(
      const bullet of
      payload.bullets
    ){
      bullets.push(
        Array.isArray(bullet)
          ?
          {
            x:bullet[0],
            y:bullet[1],
            vx:bullet[2],
            vy:bullet[3],
            radius:bullet[4],
            life:bullet[5],
            color:
              bullet[6] ||
              "#ffffff"
          }
          :
          bullet
      );
    }
  }

  if(
    Array.isArray(
      payload?.enemyBullets
    )
  ){
    enemyBullets.length=
      0;

    for(
      const bullet of
      payload.enemyBullets
    ){
      enemyBullets.push(
        Array.isArray(bullet)
          ?
          {
            x:bullet[0],
            y:bullet[1],
            vx:bullet[2],
            vy:bullet[3],
            radius:bullet[4],
            life:bullet[5]
          }
          :
          bullet
      );
    }
  }

}

function applyWorldFrame(
  frame
){

  if(
    !frame
  ){
    return;
  }

  markMultiplayerPacket();

  const frameApplyStarted=
    performance.now();

  const frameReceivedAt=
    frameApplyStarted;

  wave=
    frame.wave ??
    wave;

  score=
    frame.score ??
    score;

  money=
    frame.money ??
    money;

  spawnRemaining=
    frame.spawnRemaining ??
    spawnRemaining;

  const incomingPlayers=
    Array.isArray(
      frame.players
    )
      ?
      frame.players
      :
      [];

  for(
    const data
    of incomingPlayers
  ){
    if(
      !data?.id
    ){
      continue;
    }

    let target=
      players.get(
        data.id
      );

    if(
      !target
    ){
      target=
        createPlayer(
          data.id,
          data.nickname,
          data.job,
          data.id===
            save.playerId,
          Number(
            data.prestige
          ) ||
          0
        );

      players.set(
        data.id,
        target
      );
    }

    const targetX=
      Number(
        data.x
      );

    const targetY=
      Number(
        data.y
      );

    const isLocal=
      data.id===
      save.playerId;

    const dynamicKeys=[
      "nickname",
      "job",
      "gender",
      "prestige",
      "petIds",
      "petId",
      "angle",
      "hp",
      "maxHp",
      "shield",
      "maxShield",
      "level",
      "xp",
      "nextXp",
      "kills",
      "ultimate",
      "dead",
      "downed",
      "petX",
      "petY"
    ];

    for(
      const key
      of dynamicKeys
    ){
      if(
        Object.prototype.hasOwnProperty.call(
          data,
          key
        )
      ){
        target[key]=
          data[key];
      }
    }

    if(
      !isLocal
    ){
      target._netWeaponId=
        data.weaponId ||
        target._netWeaponId;

      target._netWeaponColorType=
        data.weaponColorType ||
        target._netWeaponColorType;
    }

    if(
      Number.isFinite(
        targetX
      ) &&
      Number.isFinite(
        targetY
      )
    ){
      if(isLocal){
        const error=
          Math.hypot(
            (target.x||0)-targetX,
            (target.y||0)-targetY
          );

        target._netAuthoritativeX=
          targetX;

        target._netAuthoritativeY=
          targetY;

        if(error>230){
          target.x=
            targetX;

          target.y=
            targetY;
        }
      }else{
        const previousTargetX=
          Number.isFinite(
            target._netTargetX
          )
            ?
            target._netTargetX
            :
            target.x;

        const previousTargetY=
          Number.isFinite(
            target._netTargetY
          )
            ?
            target._netTargetY
            :
            target.y;

        const sampleSeconds=
          clamp(
            (
              frameReceivedAt-
              (
                target._netSampleAt ||
                frameReceivedAt-
                120
              )
            )/
            1000,
            .04,
            .8
          );

        let velocityX=
          (
            targetX-
            previousTargetX
          )/
          sampleSeconds;

        let velocityY=
          (
            targetY-
            previousTargetY
          )/
          sampleSeconds;

        const velocityLength=
          Math.hypot(
            velocityX,
            velocityY
          );

        if(velocityLength>720){
          velocityX=
            velocityX/
            velocityLength*
            720;

          velocityY=
            velocityY/
            velocityLength*
            720;
        }

        target._netVelocityX=
          lerp(
            Number(target._netVelocityX)||0,
            velocityX,
            .58
          );

        target._netVelocityY=
          lerp(
            Number(target._netVelocityY)||0,
            velocityY,
            .58
          );

        target._netTargetX=
          targetX;

        target._netTargetY=
          targetY;

        target._netSampleAt=
          frameReceivedAt;

        if(
          !Number.isFinite(
            target.x
          ) ||
          !Number.isFinite(
            target.y
          )
        ){
          target.x=
            targetX;

          target.y=
            targetY;
        }
      }
    }

    if(isLocal){
      player=
        target;

      syncPersistentRunKills();
    }
  }

  /*
    v86:
    작은 적 청크만 받으므로 기존 적 배열을 매 프레임 통째로 교체하지 않는다.
    받은 적만 갱신하고, 호스트가 보낸 removedEnemyIds만 즉시 삭제한다.
  */
  const enemyMap=
    multiplayer.clientEnemyFrameMap;

  if(
    enemyMap.size===0 &&
    enemies.length
  ){
    for(const enemy of enemies){
      if(enemy?.id){
        enemyMap.set(
          enemy.id,
          enemy
        );
      }
    }
  }

  const removedIds=
    Array.isArray(
      frame.removedEnemyIds
    )
      ?
      frame.removedEnemyIds
      :
      [];

  for(
    const id
    of removedIds
  ){
    enemyMap.delete(
      id
    );
  }

  const now=
    frameReceivedAt;

  const incomingEnemies=
    Array.isArray(
      frame.enemies
    )
      ?
      frame.enemies
      :
      [];

  for(
    const encodedData
    of incomingEnemies
  ){
    const data=
      decodeNetworkEnemyFrame(
        encodedData
      );

    if(
      !data?.id
    ){
      continue;
    }

    const targetX=
      Number(
        data.x
      );

    const targetY=
      Number(
        data.y
      );

    let enemy=
      enemyMap.get(
        data.id
      );

    if(!enemy){
      enemy={
        ...data,
        x:targetX,
        y:targetY
      };

      enemyMap.set(
        data.id,
        enemy
      );

      enemies.push(
        enemy
      );
    }

    for(
      const [
        key,
        value
      ]
      of Object.entries(
        data
      )
    ){
      if(
        key!=="x" &&
        key!=="y"
      ){
        enemy[key]=
          value;
      }
    }

    if(
      Number.isFinite(
        targetX
      ) &&
      Number.isFinite(
        targetY
      )
    ){
      const previousTargetX=
        Number.isFinite(
          enemy._netTargetX
        )
          ?
          enemy._netTargetX
          :
          enemy.x;

      const previousTargetY=
        Number.isFinite(
          enemy._netTargetY
        )
          ?
          enemy._netTargetY
          :
          enemy.y;

      const sampleSeconds=
        clamp(
          (
            now-
            (
              enemy._netSampleAt ||
              now-
              140
            )
          )/
          1000,
          .05,
          1.2
        );

      let velocityX=
        (
          targetX-
          previousTargetX
        )/
        sampleSeconds;

      let velocityY=
        (
          targetY-
          previousTargetY
        )/
        sampleSeconds;

      const velocityLength=
        Math.hypot(
          velocityX,
          velocityY
        );

      if(velocityLength>520){
        velocityX=
          velocityX/
          velocityLength*
          520;

        velocityY=
          velocityY/
          velocityLength*
          520;
      }

      enemy._netVelocityX=
        lerp(
          Number(enemy._netVelocityX)||0,
          velocityX,
          .52
        );

      enemy._netVelocityY=
        lerp(
          Number(enemy._netVelocityY)||0,
          velocityY,
          .52
        );

      enemy._netTargetX=
        targetX;

      enemy._netTargetY=
        targetY;

      enemy._netSampleAt=
        now;

      if(
        !Number.isFinite(
          enemy.x
        ) ||
        !Number.isFinite(
          enemy.y
        )
      ){
        enemy.x=
          targetX;

        enemy.y=
          targetY;
      }
    }

    enemy._netLastSeenAt=
      now;
  }

  /*
    매 월드 프레임마다 Map과 enemies 배열을 통째로 다시 만들던 작업을
    제거한다. 삭제 ID는 즉시 반영하고 유실 정리는 초당 한 번만 한다.
  */
  if(
    removedIds.length ||
    now-
    multiplayer.clientEnemyPruneAt>
      1000
  ){
    const removedSet=
      new Set(
        removedIds
      );

    for(
      let i=
        enemies.length-
        1;
      i>=0;
      i--
    ){
      const enemy=
        enemies[i];

      const stale=
        Number.isFinite(
          enemy?._netLastSeenAt
        ) &&
        now-
        enemy._netLastSeenAt>
          10000 &&
        !enemy.boss;

      if(
        !enemy ||
        enemy.dead ||
        removedSet.has(
          enemy.id
        ) ||
        stale
      ){
        if(enemy?.id){
          enemyMap.delete(
            enemy.id
          );
        }

        enemies.splice(
          i,
          1
        );
      }
    }

    multiplayer.clientEnemyPruneAt=
      now;
  }

  multiplayer.lastFrameApplyMs=
    performance.now()-
    frameApplyStarted;

}

function networkBulletSnapshot(bullet){
  return{
    id:bullet.id,
    x:bullet.x,
    y:bullet.y,
    vx:bullet.vx,
    vy:bullet.vy,
    damage:bullet.damage,
    radius:bullet.radius,
    life:bullet.life,
    ownerId:bullet.ownerId,
    weaponId:bullet.weaponId,
    colorType:bullet.colorType,
    color:bullet.color,
    pierce:bullet.pierce,
    blast:bullet.blast,
    chain:bullet.chain,
    instantKill:Boolean(bullet.instantKill),
    split:Boolean(bullet.split),
    hitIds:Array.isArray(bullet.hitIds)?bullet.hitIds.slice(-12):[],
    hitObjectiveIds:Array.isArray(bullet.hitObjectiveIds)?bullet.hitObjectiveIds.slice(-8):[]
  };
}

function networkEnemyBulletSnapshot(bullet){
  return{
    x:bullet.x,
    y:bullet.y,
    vx:bullet.vx,
    vy:bullet.vy,
    damage:bullet.damage,
    radius:bullet.radius,
    life:bullet.life
  };
}

function networkEnemySnapshot(
  enemy
){

  return{
    id:enemy.id,
    type:enemy.type,
    name:enemy.name,
    x:enemy.x,
    y:enemy.y,
    angle:enemy.angle,
    radius:enemy.radius,
    maxHp:enemy.maxHp,
    hp:enemy.hp,
    speed:enemy.speed,
    damage:enemy.damage,
    color:enemy.color,
    elite:Boolean(enemy.elite),
    boss:Boolean(enemy.boss),
    bossIndex:enemy.bossIndex,
    dead:Boolean(enemy.dead),
    burn:enemy.burn,
    poison:enemy.poison,
    slow:enemy.slow,
    contactTimer:enemy.contactTimer,
    shootTimer:enemy.shootTimer,
    skillTimer:enemy.skillTimer,
    gait:enemy.gait,
    hitFlash:enemy.hitFlash,
    textCooldown:enemy.textCooldown,

    /*
      v56/v63 확장 적 변형 및 보스 약점 상태.
      호스트 승계 후 AI를 계속 돌리는 데 필요한 값만 보존한다.
    */
    v56Applied:enemy.v56Applied,
    v56RegenPerSecond:enemy.v56RegenPerSecond,
    v56SplitChild:enemy.v56SplitChild,
    v56Variant:enemy.v56Variant,
    weakBroken:enemy.weakBroken,
    weakHp:enemy.weakHp
  };

}

function makeSnapshot(){
  return{
    snapshotSeq:++multiplayer.snapshotSeq,
    serverTime:Date.now(),
    hostId:multiplayer.hostId,
    hostSessionId:multiplayer.hostSessionId,
    wave,
    score,
    money,
    spawnRemaining,
    currentRoute,
    selectedRoute,
    eliteWave,
    weather,
    gameClockMinutes,
    players:[...players.values()].map(p=>({
      id:p.id,
      nickname:p.nickname,
      job:p.job,
      gender:p.gender,
      prestige:p.prestige || 0,
      petIds:getOwnerEquippedPets(p),
      petId:p.petId,
      ownedPets:p.ownedPets,
      x:p.x,
      y:p.y,
      angle:p.angle,
      hp:p.hp,
      maxHp:p.maxHp,
      shield:p.shield,
      maxShield:p.maxShield,
      level:p.level,
      xp:p.xp,
      nextXp:p.nextXp,
      kills:p.kills,
      ultimate:p.ultimate,
      weaponSlots:p.weaponSlots,
      activeSlot:p.activeSlot,
      weaponLevels:p.weaponLevels,
      weaponColors:p.weaponColors,
      unlockedEvolutions:p.unlockedEvolutions,
      loadoutRevision:p._loadoutRevision || 0,
      buffs:p.buffs,
      dead:p.dead,
      downed:p.downed,
      meleeWeapon:p.meleeWeapon,
      ownedMelee:p.ownedMelee,
      petX:p.petX,
      petY:p.petY
    })),
    // 적은 호스트 승계 시 AI를 계속 돌릴 수 있도록 상세 상태를 저주기로 보존한다.
    enemies:enemies
      .filter(enemy=>!enemy.dead)
      .slice(0,getActiveEnemyCap())
      .map(networkEnemySnapshot)
  };
}

function sendWorldSnapshot(){
  if(multiplayer.active && multiplayer.isHost){
    sendRoomEvent("snapshot",makeSnapshot(),{silent:true});
  }
}

function applyWorldSnapshot(snapshot){
  if(!snapshot) return;

  markMultiplayerPacket();

  multiplayer.snapshotTimeoutStrikes=
    0;

  multiplayer.lastSnapshotTimeoutCheckAt=
    0;

  wave=snapshot.wave??wave;
  score=snapshot.score??score;
  money=snapshot.money??money;
  spawnRemaining=snapshot.spawnRemaining??spawnRemaining;
  currentRoute=snapshot.currentRoute??currentRoute;
  selectedRoute=snapshot.selectedRoute??selectedRoute;
  eliteWave=Boolean(snapshot.eliteWave);
  weather=snapshot.weather??weather;
  gameClockMinutes=snapshot.gameClockMinutes??gameClockMinutes;

  const incomingPlayers=Array.isArray(snapshot.players)?snapshot.players:[];
  const incomingPlayerIds=new Set();

  for(const data of incomingPlayers){
    incomingPlayerIds.add(data.id);

    let target=players.get(data.id);
    if(!target){
      target=createPlayer(
        data.id,
        data.nickname,
        data.job,
        data.id===save.playerId,
        Number(data.prestige)||0
      );
      players.set(data.id,target);
    }

    const targetX=Number(data.x);
    const targetY=Number(data.y);
    const isLocal=data.id===save.playerId;

    const stateData={...data};
    delete stateData.x;
    delete stateData.y;

    /*
      클라이언트가 상점에서 막 변경한 로드아웃보다
      호스트 스냅샷 revision이 오래되면 장비 관련 필드는 적용하지 않는다.
      위치/체력/점수 등 전투 권위 상태는 계속 호스트 값을 따른다.
    */
    if(
      isLocal &&
      !multiplayer.isHost
    ){
      const incomingLoadoutRevision=
        Math.max(
          0,
          Math.floor(
            Number(
              data.loadoutRevision
            ) ||
            0
          )
        );

      if(
        incomingLoadoutRevision<
        multiplayer.localLoadoutRevision
      ){
        delete stateData.weaponSlots;
        delete stateData.activeSlot;
        delete stateData.weaponLevels;
        delete stateData.weaponColors;
        delete stateData.unlockedEvolutions;
        delete stateData.meleeWeapon;
        delete stateData.ownedMelee;
        delete stateData.petIds;
        delete stateData.petId;
        delete stateData.ownedPets;
        delete stateData.loadoutRevision;
      }else{
        multiplayer.lastLoadoutAck=
          Math.max(
            multiplayer.lastLoadoutAck,
            incomingLoadoutRevision
          );
      }
    }

    Object.assign(target,stateData);

    if(
      !isLocal
    ){
      const visualWeaponId=
        target.weaponSlots?.[
          target.activeSlot
        ];

      if(
        visualWeaponId
      ){
        target._netWeaponId=
          visualWeaponId;

        target._netWeaponColorType=
          target.weaponColors?.[
            visualWeaponId
          ] ||
          target._netWeaponColorType ||
          "power";
      }
    }

    if(
      Object.prototype.hasOwnProperty.call(
        data,
        "loadoutRevision"
      )
    ){
      target._loadoutRevision=
        Math.max(
          Number(
            target._loadoutRevision
          ) ||
          0,
          Number(
            data.loadoutRevision
          ) ||
          0
        );
    }

    if(Number.isFinite(targetX)&&Number.isFinite(targetY)){
      if(isLocal){
        const error=Math.hypot((target.x||0)-targetX,(target.y||0)-targetY);

        target._netAuthoritativeX=targetX;
        target._netAuthoritativeY=targetY;

        if(error>230){
          target.x=targetX;
          target.y=targetY;
        }
      }else{
        target._netTargetX=targetX;
        target._netTargetY=targetY;

        if(!Number.isFinite(target.x)||!Number.isFinite(target.y)){
          target.x=targetX;
          target.y=targetY;
        }
      }
    }

    if(isLocal){
      player=target;
      syncPersistentRunKills();
    }
  }

  const previousEnemies=new Map(
    enemies
      .filter(enemy=>enemy&&enemy.id)
      .map(enemy=>[enemy.id,enemy])
  );

  const nextEnemies=[];

  for(const data of Array.isArray(snapshot.enemies)?snapshot.enemies:[]){
    const targetX=Number(data.x);
    const targetY=Number(data.y);
    const old=previousEnemies.get(data.id);

    if(old){
      const stateData={...data};
      delete stateData.x;
      delete stateData.y;
      Object.assign(old,stateData);

      if(Number.isFinite(targetX)&&Number.isFinite(targetY)){
        old._netTargetX=targetX;
        old._netTargetY=targetY;
      }

      nextEnemies.push(old);
    }else{
      const enemy={...data};
      enemy._netTargetX=targetX;
      enemy._netTargetY=targetY;
      nextEnemies.push(enemy);
    }
  }

  enemies.length=0;
  enemies.push(...nextEnemies);

  multiplayer.clientEnemyFrameMap.clear();

  for(const enemy of enemies){
    if(enemy?.id){
      enemy._netLastSeenAt=
        performance.now();

      multiplayer.clientEnemyFrameMap.set(
        enemy.id,
        enemy
      );
    }
  }

}

function updateClientNetworkVisuals(dt){
  if(!multiplayer.active || multiplayer.isHost) return;

  const visualDt=
    Math.min(
      dt,
      .05
    );

  const playerBlend=
    1-
    Math.pow(
      .00035,
      visualDt
    );

  const enemyBlend=
    1-
    Math.pow(
      .00065,
      visualDt
    );

  const localCorrectionBlend=
    1-
    Math.pow(
      .075,
      visualDt
    );

  const now=
    performance.now();

  for(const member of players.values()){
    if(member.id===save.playerId){
      if(
        Number.isFinite(
          member._netAuthoritativeX
        ) &&
        Number.isFinite(
          member._netAuthoritativeY
        )
      ){
        const error=
          Math.hypot(
            member.x-
            member._netAuthoritativeX,
            member.y-
            member._netAuthoritativeY
          );

        if(error>10&&error<230){
          member.x=
            lerp(
              member.x,
              member._netAuthoritativeX,
              localCorrectionBlend
            );

          member.y=
            lerp(
              member.y,
              member._netAuthoritativeY,
              localCorrectionBlend
            );
        }
      }

      continue;
    }

    const predictionSeconds=
      Math.min(
        .24,
        Math.max(
          0,
          (
            now-
            (
              member._netSampleAt ||
              now
            )
          )/
          1000
        )
      );

    if(Number.isFinite(member._netTargetX)){
      member.x=
        lerp(
          member.x,
          member._netTargetX+
          (
            Number(member._netVelocityX)||
            0
          )*
          predictionSeconds,
          playerBlend
        );
    }

    if(Number.isFinite(member._netTargetY)){
      member.y=
        lerp(
          member.y,
          member._netTargetY+
          (
            Number(member._netVelocityY)||
            0
          )*
          predictionSeconds,
          playerBlend
        );
    }
  }

  for(const enemy of enemies){
    const predictionSeconds=
      Math.min(
        .28,
        Math.max(
          0,
          (
            now-
            (
              enemy._netSampleAt ||
              now
            )
          )/
          1000
        )
      );

    if(Number.isFinite(enemy._netTargetX)){
      enemy.x=
        lerp(
          enemy.x,
          enemy._netTargetX+
          (
            Number(enemy._netVelocityX)||
            0
          )*
          predictionSeconds,
          enemyBlend
        );
    }

    if(Number.isFinite(enemy._netTargetY)){
      enemy.y=
        lerp(
          enemy.y,
          enemy._netTargetY+
          (
            Number(enemy._netVelocityY)||
            0
          )*
          predictionSeconds,
          enemyBlend
        );
    }
  }

  // 클라이언트에서는 충돌 판정 없이 화면상 투사체만 속도로 진행시켜
  // 스냅샷 사이의 끊김을 줄인다. 다음 스냅샷에서 다시 정확히 보정된다.
  for(const bullet of bullets){
    if(Number.isFinite(bullet.vx)) bullet.x+=bullet.vx*dt;
    if(Number.isFinite(bullet.vy)) bullet.y+=bullet.vy*dt;
    if(Number.isFinite(bullet.life)) bullet.life-=dt;
  }

  for(const bullet of enemyBullets){
    if(Number.isFinite(bullet.vx)) bullet.x+=bullet.vx*dt;
    if(Number.isFinite(bullet.vy)) bullet.y+=bullet.vy*dt;
    if(Number.isFinite(bullet.life)) bullet.life-=dt;
  }

  for(let i=bullets.length-1;i>=0;i--){
    if(Number.isFinite(bullets[i].life)&&bullets[i].life<=0){
      bullets.splice(i,1);
    }
  }

  for(let i=enemyBullets.length-1;i>=0;i--){
    if(Number.isFinite(enemyBullets[i].life)&&enemyBullets[i].life<=0){
      enemyBullets.splice(i,1);
    }
  }
}

async function roomHeartbeat(){
  if(!multiplayer.active || !multiplayer.roomCode || !sbClient) return;
  try{
    await sbClient.rpc("lw_room_heartbeat",{
      p_room_code:multiplayer.roomCode,
      p_player_id:save.playerId
    });
  }catch(error){
    console.warn("heartbeat 오류",error);
  }
}

async function createOnlineRoom(isPublic){
  requireNickname();
  requireOnline();

  const {data,error}=await sbClient.rpc("lw_create_room",{
    p_player_id:save.playerId,
    p_nickname:save.nickname,
    p_job:save.selectedJob,
    p_is_public:Boolean(isPublic),
    p_max_players:MULTIPLAYER_MAX_PLAYERS
  });

  if(error) throw error;
  const code=normalizeRoomCode(Array.isArray(data)?data[0]:data);
  await connectRealtimeRoom(code,{isPublic:Boolean(isPublic),forceHost:true});
}

async function joinOnlineRoom(code,{isPublic=false}={}){
  requireNickname();
  requireOnline();

  const cleanCode=normalizeRoomCode(code);

  if(cleanCode.length!==6){
    throw new Error("방 코드는 영문·숫자 6자리로 입력하세요.");
  }

  const {data,error}=await sbClient.rpc("lw_join_room",{
    p_room_code:cleanCode,
    p_player_id:save.playerId,
    p_nickname:save.nickname,
    p_job:save.selectedJob
  });

  if(error) throw error;
  await connectRealtimeRoom(normalizeRoomCode(data||cleanCode),{isPublic});
}

async function loadPublicRooms(){
  requireOnline();
  ui.publicRoomStatus.textContent="공개 방 불러오는 중...";
  ui.publicRoomList.innerHTML="";

  const {data,error}=await sbClient.rpc("lw_list_public_rooms");
  if(error) throw error;

  const rooms=Array.isArray(data)?data:[];
  ui.publicRoomStatus.textContent=rooms.length?`참가 가능한 공개 방 ${rooms.length}개`:"현재 참가 가능한 공개 방이 없습니다.";

  for(const room of rooms){
    const row=document.createElement("div");
    row.className="public-room-row";

    const name=document.createElement("div");
    name.innerHTML=`<b>${room.host_nickname || "HOST"}</b><br><small>${room.room_code}</small>`;

    const count=document.createElement("span");
    count.textContent=`${room.player_count}/${room.max_players}`;

    const button=document.createElement("button");
    button.className="btn primary";
    button.textContent="참가";
    button.onclick=async()=>{
      try{await joinOnlineRoom(room.room_code,{isPublic:true});}
      catch(error){reportRuntimeError(error,"공개 방 참가");}
    };

    row.append(name,count,button);
    ui.publicRoomList.append(row);
  }
}

async function randomMatch(){
  requireNickname();
  requireOnline();

  ui.publicRoomStatus.textContent="랜덤 매칭 중...";
  const {data,error}=await sbClient.rpc("lw_random_match",{
    p_player_id:save.playerId,
    p_nickname:save.nickname,
    p_job:save.selectedJob
  });

  if(error) throw error;
  const result=Array.isArray(data)?data[0]:data;
  const code=normalizeRoomCode(result?.room_code || result);
  await connectRealtimeRoom(code,{isPublic:true,forceHost:Boolean(result?.created)});
  showMessage(result?.created?"새 공개 방 생성":"공개 방 매칭",code);
}

async function startMultiplayerGame(){
  if(!multiplayer.active || !multiplayer.isHost || multiplayer.starting) return;

  multiplayer.starting=true;
  renderLobby();
  try{
    if(sbClient){
      await sbClient.rpc("lw_set_room_status",{
        p_room_code:multiplayer.roomCode,
        p_player_id:save.playerId,
        p_status:"playing"
      });
    }
  }catch(error){
    console.warn("방 상태 변경 오류",error);
  }

  const sharedStartMoney=
    getPrestigeBonuses().startMoney;

  sendCriticalRoomEvent(
    "start_game",
    {
      clock:8*60,
      money:sharedStartMoney
    }
  );

  gameMode="multi";
  hideOverlay(ui.lobby);
  startRun("multi");
  money=sharedStartMoney;
  refreshSharedMoneyUi();
  multiplayer.starting=false;
}



/* =========================================================
   지속 오류 표시
========================================================= */

addEventListener("pagehide",()=>{
  if(state==="playing"||state==="waveComplete"){
    syncPersistentRunKills({persistNow:true});
    submitRanking({silent:true,keepalive:true}).catch(()=>{});
  }
});

function formatRuntimeError(error){

  if(error instanceof Error){
    return `${error.name}: ${error.message}\n${error.stack || ""}`.trim();
  }

  if(
    error &&
    typeof error===
      "object"
  ){

    const lines=[];

    const labels=[
      ["name","이름"],
      ["message","메시지"],
      ["details","상세"],
      ["hint","힌트"],
      ["code","코드"],
      ["status","상태"],
      ["statusCode","상태 코드"]
    ];

    for(const [key,label] of labels){
      const value=error[key];
      if(value!==undefined && value!==null && value!==""){
        lines.push(`${label}: ${String(value)}`);
      }
    }

    if(!lines.length){
      try{
        lines.push(JSON.stringify(error,null,2));
      }catch{
        lines.push(Object.prototype.toString.call(error));
      }
    }

    return lines.join("\n");
  }

  return String(error);
}

function reportRuntimeError(error,context="게임 실행"){
  const message=
    formatRuntimeError(error);

  lastRuntimeError={
    time:new Date().toISOString(),
    context,
    message
  };

  if(ui.errorMessage){
    ui.errorMessage.textContent=
      `[${lastRuntimeError.time}]\n위치: ${context}\n\n${message}\n\n이 화면을 캡처해서 제작자에게 보내주세요.`;
  }

  if(ui.errorOverlay){
    showOverlay(ui.errorOverlay);
  }

  console.error("LAST WAVE 오류",context,error);
}

window.addEventListener("error",event=>{
  reportRuntimeError(event.error || new Error(event.message),"window.error");
});

window.addEventListener("unhandledrejection",event=>{
  reportRuntimeError(event.reason || new Error("처리되지 않은 Promise 오류"),"unhandledrejection");
});

/* =========================================================
   메뉴 이벤트
========================================================= */

$("nicknameSaveButton").onclick=()=>{
  Promise.resolve(saveNickname()).catch(error=>{
    ui.nicknameStatus.textContent=`닉네임 설정 실패: ${friendlyAuthError(error,"닉네임 설정")}`;
  });
};

$("nicknameInput").addEventListener(
  "keydown",
  event => {

    if(
      event.isComposing
    ){
      return;
    }

    if(
      event.key===
      "Enter"
    ){

      saveNickname();

    }

  }
);


$("accountForm").addEventListener("submit",event=>{
  event.preventDefault();
  if(IS_MOBILE&&typeof openMobileAccountPortal==="function"){openMobileAccountPortal("login");return;}
  accountSignIn().catch(error=>updateAccountStatus(`로그인 실패: ${friendlyAuthError(error,"로그인")}`,"error"));
});
$("accountSignUpButton").onclick=()=>{
  if(IS_MOBILE&&typeof openMobileAccountPortal==="function"){openMobileAccountPortal("signup");return;}
  accountSignUp().catch(error=>updateAccountStatus(`계정 생성 실패: ${friendlyAuthError(error,"계정 생성")}`,"error"));
};
$("accountConnectionButton").onclick=async()=>{try{await accountConnectionCheck();}catch(error){updateAccountStatus(`연결 확인 실패: ${friendlyAuthError(error,"연결 확인")}`,"error");}};
$("accountSyncButton").onclick=async()=>{try{updateAccountStatus("수동 동기화 중...","syncing");await syncCloudProfile({throwIfOffline:true,force:true});await pullCloudProfile({force:true});}catch(error){updateAccountStatus(`동기화 실패: ${friendlyAuthError(error,"동기화")}`,"error");}};
$("accountSignOutButton").onclick=async()=>{try{await accountSignOut();}catch(error){updateAccountStatus(`로그아웃 실패: ${friendlyAuthError(error,"로그아웃")}`,"error");}};
$("accountDeleteButton").onclick=()=>openAccountDeleteDialog();

$("prestigeMenuButton").onclick=()=>performPrestige();
$("prestigeButton").onclick=()=>performPrestige();

$("resetDataButton").onclick=()=>{
  try{openResetDataDialog();}catch(error){ui.nicknameStatus.textContent=error.message;}
};
$("resetCancelButton").onclick=()=>hideOverlay(ui.resetDataOverlay);
ui.resetNicknameInput.addEventListener("input",updateResetMatchState);
ui.resetNicknameInput.addEventListener("keydown",event=>{
  if(event.key==="Enter"&&!$("resetConfirmButton").disabled){
    performFullReset().catch(error=>reportRuntimeError(error,"전체 데이터 초기화"));
  }
});
$("resetConfirmButton").onclick=()=>performFullReset().catch(error=>reportRuntimeError(error,"전체 데이터 초기화"));



function applyGraphicsMode(mode){
  graphicsMode=GRAPHICS_MODES[mode] ? mode : "normal";
  save.graphicsMode=graphicsMode;
  persist();

  applyPerformanceCaps();

  for(const key of Object.keys(GRAPHICS_MODES)){
    document.body.classList.toggle(`graphics-${key}`,key===graphicsMode);
  }

  if(ui.graphicsSelect){
    ui.graphicsSelect.value=graphicsMode;
  }

  resize();
}

function appendCatalogCard(container,title,description,stats){
  if(!container) return;

  const card=document.createElement("div");
  card.className="catalog-card";

  const heading=document.createElement("h4");
  heading.textContent=title;

  const body=document.createElement("p");
  body.textContent=description;

  const stat=document.createElement("p");
  stat.className="catalog-stat";
  stat.textContent=stats;

  card.append(heading,body,stat);
  container.append(card);
}

function renderDetailedHelpCatalog(){
  const weaponCatalog=$("weaponHelpCatalog");
  const meleeCatalog=$("meleeHelpCatalog");
  const petCatalog=$("petHelpCatalog");
  const ultimateCatalog=$("ultimateHelpCatalog");
  const fusionCatalog=$("fusionHelpCatalog");

  if(weaponCatalog){
    weaponCatalog.innerHTML="";

    const table=document.createElement("table");
    table.className="weapon-help-table";

    const thead=document.createElement("thead");
    const headRow=document.createElement("tr");

    for(const label of ["무기","분류","피해","연사","탄속","특수","획득","설명"]){
      const th=document.createElement("th");
      th.textContent=label;
      headRow.append(th);
    }

    thead.append(headRow);
    table.append(thead);

    const tbody=document.createElement("tbody");

    for(const [id,weapon] of Object.entries(WEAPONS)){
      if(weapon.admin) continue;

      const special=[];
      if((weapon.pellets||1)>1) special.push(`산탄 ${weapon.pellets}`);
      if((weapon.pierce||0)>0) special.push(`관통 ${weapon.pierce}`);
      if((weapon.blast||0)>0) special.push(`폭발 ${weapon.blast}`);
      if((weapon.chain||0)>0) special.push(`연쇄 ${weapon.chain}`);
      if(weapon.replica) special.push("복제품");

      const obtain=weapon.fusion
        ? "무기 합체"
        : weapon.cost===0
          ? "기본 지급"
          : `₩${formatNumber(weapon.cost)}`;

      const values=[
        weapon.name,
        weapon.category||"총기",
        formatNumber(weapon.damage),
        `${weapon.rate}/s`,
        formatNumber(weapon.speed),
        special.length?special.join(" · "):"기본형",
        obtain,
        weapon.desc||"설명 없음"
      ];

      const row=document.createElement("tr");

      for(const value of values){
        const td=document.createElement("td");
        td.textContent=value;
        row.append(td);
      }

      tbody.append(row);
    }

    table.append(tbody);
    weaponCatalog.append(table);
  }

  if(meleeCatalog){
    meleeCatalog.innerHTML="";

    for(const [id,item] of Object.entries(MELEE_WEAPONS)){
      const colorNote=id==="lightsaber"
        ? " · 현재 장착 총기의 탄환 색상을 검광 색상으로 사용"
        : "";

      appendCatalogCard(
        meleeCatalog,
        item.name,
        item.desc || "설명 없음",
        `피해 ${item.damage} · 사거리 ${item.range} · 재사용 ${item.cooldown.toFixed(2)}초 · 베기각 ${Math.round(item.arc*180/Math.PI)}°${item.slow?` · 둔화 ${item.slow}초`:""}${colorNote}`
      );
    }
  }

  if(petCatalog){
    petCatalog.innerHTML="";

    for(const [id,pet] of Object.entries(PETS)){
      const stats=[];
      if(pet.damage) stats.push(`피해 ${pet.damage}`);
      if(pet.rate) stats.push(`작동 ${pet.rate}/s`);
      if(pet.range) stats.push(`범위 ${pet.range}`);
      if(pet.heal) stats.push(`회복 ${pet.heal}`);
      if(pet.pierce) stats.push(`관통 ${pet.pierce}`);
      if(pet.shield) stats.push("적탄 제거 보조");

      appendCatalogCard(
        petCatalog,
        pet.name,
        `${pet.desc} ${pet.details || ""}`,
        `${pet.cost===0?"기본 보유":`가격 ₩${formatNumber(pet.cost)}`} · ${stats.join(" · ")}`
      );
    }
  }

  if(ultimateCatalog){
    ultimateCatalog.innerHTML="";

    for(const [jobId,job] of Object.entries(JOBS)){
      for(const ultimate of job.ultimates){
        appendCatalogCard(
          ultimateCatalog,
          `${job.name} · ${ultimate.name}`,
          ultimate.desc,
          `직업: ${job.name} · 직업 기본 효과: ${job.desc} · 같은 직업의 다른 궁극기와 자유롭게 선택 가능`
        );
      }
    }
  }

  if(fusionCatalog){
    fusionCatalog.innerHTML="";

    for(const recipe of FUSIONS){
      const requiredNames=recipe.requires
        .map(id=>WEAPONS[id]?.name || id)
        .join(" + ");

      const colorName=COLORS.find(color=>color.type===recipe.color)?.name || "색상 조건 없음";

      appendCatalogCard(
        fusionCatalog,
        recipe.name,
        recipe.desc,
        `필요 무기: ${requiredNames} · 필요한 색상: ${colorName} · 재료 무기 중 하나에 해당 색상을 장착해야 합체 가능`
      );
    }
  }
}


function renderPetSelect(){
  if(!ui.petSelect) return;

  normalizeSavedPetSelection();

  const selected=
    [
      ...save.selectedPets
    ];

  const limit=
    getPetSlotLimit();

  ui.petSelect.innerHTML=
    "";

  const placeholder=
    document.createElement(
      "option"
    );

  placeholder.value=
    "";

  placeholder.textContent=
    "아래 버튼으로 여러 펫을 장착하세요";

  ui.petSelect.append(
    placeholder
  );

  for(
    const [
      id,
      pet
    ] of Object.entries(
      PETS
    )
  ){
    if(
      !save.ownedPets.includes(
        id
      )
    ){
      continue;
    }

    const option=
      document.createElement(
        "option"
      );

    option.value=
      id;

    option.textContent=
      `${selected.includes(id) ? "✓ " : ""}${pet.name}`;

    ui.petSelect.append(
      option
    );
  }

  ui.petSelect.value=
    "";

  if(
    ui.petLoadoutSummary
  ){
    ui.petLoadoutSummary.textContent=
      `장착 ${selected.length}/${limit} · 기본 2칸 + 환생 ${Math.max(0,save.prestige)}칸`;
  }

  if(
    ui.petLoadoutButtons
  ){
    ui.petLoadoutButtons.innerHTML=
      "";

    for(
      const id of
      save.ownedPets
    ){
      const pet=
        PETS[
          id
        ];

      if(
        !pet
      ){
        continue;
      }

      const active=
        selected.includes(
          id
        );

      const button=
        document.createElement(
          "button"
        );

      button.type=
        "button";

      button.className=
        "btn"+
        (
          active
            ?
            " selected"
            :
            ""
        );

      button.textContent=
        `${active ? "✓ " : ""}${pet.name}`;

      button.disabled=
        !active &&
        selected.length>=
        limit;

      button.onclick=
        () => {

          if(
            toggleSavedPetSelection(
              id
            )
          ){
            renderPetSelect();
          }

        };

      ui.petLoadoutButtons.append(
        button
      );
    }
  }
}


ui.genderSelect.onchange=()=>{
  save.gender=ui.genderSelect.value==="female"?"female":"male";
  persist();
};

ui.graphicsSelect.onchange=()=>{
  applyGraphicsMode(ui.graphicsSelect.value);
};

ui.petSelect.onchange=()=>{
  const id=
    ui.petSelect.value;

  if(
    id
  ){
    toggleSavedPetSelection(
      id
    );

    renderPetSelect();
  }
};

function syncAudioSettingsUI(){
  if(ui.soundSelect){
    ui.soundSelect.value=save.soundEnabled===false?"off":"on";
  }

  if(ui.bgmVolume){
    ui.bgmVolume.value=String(Math.round(clamp(Number(save.bgmVolume ?? .34),0,1)*100));
  }

  if(ui.sfxVolume){
    ui.sfxVolume.value=String(Math.round(clamp(Number(save.sfxVolume ?? .68),0,1)*100));
  }

  if(ui.bgmVolumeText){
    ui.bgmVolumeText.textContent=`${ui.bgmVolume.value}%`;
  }

  if(ui.sfxVolumeText){
    ui.sfxVolumeText.textContent=`${ui.sfxVolume.value}%`;
  }

  if(ui.gunVolume){
    ui.gunVolume.value=String(Math.round(clamp(Number(save.gunVolume ?? .24),0,1)*100));
  }

  if(ui.gunVolumeText){
    ui.gunVolumeText.textContent=`${ui.gunVolume.value}%`;
  }
}

ui.soundSelect.onchange=()=>{
  save.soundEnabled=ui.soundSelect.value!=="off";
  persist();

  if(save.soundEnabled){
    unlockAudio();
  }

  updateAudioVolumes();
  syncAudioSettingsUI();
};

ui.bgmVolume.oninput=()=>{
  save.bgmVolume=clamp(Number(ui.bgmVolume.value)/100,0,1);
  ui.bgmVolumeText.textContent=`${ui.bgmVolume.value}%`;
  persist();
  updateAudioVolumes();
};

ui.sfxVolume.oninput=()=>{
  save.sfxVolume=clamp(Number(ui.sfxVolume.value)/100,0,1);
  ui.sfxVolumeText.textContent=`${ui.sfxVolume.value}%`;
  persist();
  updateAudioVolumes();
};

ui.gunVolume.oninput=()=>{
  save.gunVolume=clamp(Number(ui.gunVolume.value)/100,0,1);
  ui.gunVolumeText.textContent=`${ui.gunVolume.value}%`;
  persist();
  updateAudioVolumes();
};

$("multiButton").onclick=()=>{
  try{
    requireNickname();
    hideOverlay(ui.menu);
    showOverlay(ui.multiMenu);
    loadPublicRooms().catch(error=>{
      ui.publicRoomStatus.textContent=`공개 방 조회 실패: ${error.message}`;
    });
  }catch(error){
    ui.nicknameStatus.textContent=error.message;
  }
};

$("multiBackButton").onclick=()=>{
  hideOverlay(ui.multiMenu);
  showOverlay(ui.menu);
};

$("createRoomButton").onclick=async()=>{
  try{await createOnlineRoom(false);}
  catch(error){reportRuntimeError(error,"비공개 방 만들기");}
};

$("createPublicRoomButton").onclick=async()=>{
  try{await createOnlineRoom(true);}
  catch(error){reportRuntimeError(error,"공개 방 만들기");}
};

$("randomMatchButton").onclick=async()=>{
  try{await randomMatch();}
  catch(error){reportRuntimeError(error,"랜덤 매치");}
};

$("refreshPublicRoomsButton").onclick=async()=>{
  try{await loadPublicRooms();}
  catch(error){ui.publicRoomStatus.textContent=`조회 실패: ${error.message}`;}
};

$("joinRoomButton").onclick=async()=>{
  try{await joinOnlineRoom($("roomCodeInput").value,{isPublic:false});}
  catch(error){reportRuntimeError(error,"방 코드 참가");}
};

$("leaveRoomButton").onclick=async()=>{
  await leaveMultiplayer();
  hideOverlay(ui.lobby);
  showOverlay(ui.multiMenu);
};

$("roomStartButton").onclick=startMultiplayerGame;

$("copyErrorButton").onclick=async()=>{
  try{
    await navigator.clipboard.writeText(ui.errorMessage.textContent);
    $("copyErrorButton").textContent="복사 완료";
  }catch{
    $("copyErrorButton").textContent="복사 실패 · 직접 선택해서 복사";
  }
};

$("meleeButton").onclick=useMelee;


$("autoToggle").onclick=
  () =>
    setAuto(
      !autoMode
    );

$("soloButton").onclick=
  () => {

    gameMode=
      "normal";

    showMessage(
      "솔로 플레이 선택"
    );

  };

$("dailyButton").onclick=
  () => {

    gameMode=
      "daily";

    showMessage(
      "DAILY CHALLENGE"
    );

  };

$("startButton").onclick=
  () => {

    try{

      startRun(
        gameMode
      );

    }catch(
      error
    ){

      ui.nicknameStatus.textContent=
        error.message;

    }

  };

$("helpButton").onclick=
  () => {
    renderDetailedHelpCatalog();
    showOverlay(
      ui.help
    );
  };

$("pauseHelpButton").onclick=
  () => {
    renderDetailedHelpCatalog();
    showOverlay(
      ui.help
    );
  };

$("helpCloseButton").onclick=
  () =>
    hideOverlay(
      ui.help
    );

$("rankButton").onclick=
  () => {

    showOverlay(
      ui.rankings
    );

    loadRankings(
      "normal"
    );

  };

$("rankingCloseButton").onclick=
  () =>
    hideOverlay(
      ui.rankings
    );

document
  .querySelectorAll(
    ".rank-tab"
  )
  .forEach(
    button => {

      button.onclick=
        () => {

          document
            .querySelectorAll(
              ".rank-tab"
            )
            .forEach(
              item =>
                item.classList.remove(
                  "primary"
                )
            );

          button.classList.add(
            "primary"
          );

          loadRankings(
            button.dataset.mode
          );

        };

    }
  );

$("nextWaveButton").onclick=
  () => {

    if(multiplayer.active && !multiplayer.isHost){
      showMessage("방장 대기 중","방장이 다음 웨이브를 시작합니다.");
      return;
    }

    hideOverlay(
      ui.shop
    );

    if(multiplayer.active && multiplayer.isHost){
      sendCriticalRoomEvent("next_wave",{});
    }

    startWave();

  };

$("upgradeButton").onclick=
  () => {

    const id=
      getWeaponId();

    if(
      id===
      "rainbow"
    ){

      return;

    }

    const level=
      player.weaponLevels[id] ||
      0;

    const cost=
      420+
      level*
      360+
      level*level*35;

    spendSharedRunMoney(
      cost,
      `upgrade:${player.id}:${id}:${level}`,
      () => {

        const chance=
          Math.min(
            .98,
            UPGRADE_SUCCESS[
              Math.min(
                level,
                9
              )
            ]+
            getPrestigeBonuses().upgradeBonus
          );

        let resultMessage=
          "강화 실패 · 단계 유지";

        if(
          runRandom()<
          chance
        ){

          player.weaponLevels[id]++;

          resultMessage=
            "강화 성공";

          playSfx("upgradeSuccess");

        }else{

          playSfx("upgradeFail");

        }

        syncShopEconomyUI();

        $("upgradeResult").textContent=
          resultMessage;

        notifyMultiplayerLoadoutChanged();

      },
      message => {

        $("upgradeResult").textContent=
          message ||
          "공용 돈이 부족합니다.";

      }
    );

  };

$("evolveButton").onclick=
  () => {

    const id=
      getWeaponId();

    if(
      evolutionCores<=
      0
    ){

      showMessage(
        "진화 프리즘 부족"
      );

      return;

    }

    evolutionCores--;

    playSfx("evolve");

    player.unlockedEvolutions=
      {
        ...(
          player.unlockedEvolutions ||
          {}
        ),

        [id]:
          true
      };

    /*
      v74:
      무기 진화는 현재 판 전용이다.
      계정/로컬/클라우드 저장 데이터에는 기록하지 않는다.
    */
    notifyMultiplayerLoadoutChanged();

    syncShopEconomyUI({
      clearUpgradeResult:true
    });
    renderColors();

  };

$("pauseButton").onclick=
  togglePause;

$("resumeButton").onclick=
  togglePause;

$("ultimateButton").onclick=
  useUltimate;

$("dashButton").onclick=
  dash;

$("quitButton").onclick=
  returnToMenu;

$("restartButton").onclick=
  returnToMenu;

function togglePause(){

  if(
    state!==
    "playing"
  ){

    return;

  }

  if(
    ui.pauseMenu.style.display===
    "flex"
  ){

    paused=
      false;

    hideOverlay(
      ui.pauseMenu
    );

  }else{

    paused=
      true;

    showOverlay(
      ui.pauseMenu
    );

  }

}

function returnToMenu(){

  /*
    호스트가 관리자 일시정지 중 메뉴로 나가더라도
    참가자에게 해제 신호를 먼저 보내 영구 정지를 방지한다.
  */
  if(
    multiplayer.active &&
    multiplayer.isHost &&
    multiplayer.adminPaused
  ){
    setMultiplayerAdminPause(
      false
    );
  }

  if(multiplayer.active){
    leaveMultiplayer();
  }

  state=
    "menu";

  paused=
    false;

  adminInvincible=
    false;

  input.firing=
    false;

  adminPausedByPanel=
    false;

  multiplayer.adminPaused=
    false;

  hideOverlay(
    ui.adminLogin
  );

  hideOverlay(
    ui.adminPanel
  );

  hideOverlay(
    ui.pauseMenu
  );

  hideOverlay(
    ui.gameOver
  );

  hideOverlay(
    ui.shop
  );

  showOverlay(
    ui.menu
  );

  renderJobs();
  renderPetSelect();
  refreshProfileSummary();

}

/* =========================================================
   관리자 숨김 진입
========================================================= */

addEventListener(
  "keydown",
  event => {

    if(
      event.code===
      "F2"
    ){

      event.preventDefault();

      openAdminLogin();

    }

  }
);

let titleTapCount=
  0;

let titleTapStart=
  0;

$("gameTitle").addEventListener(
  "pointerdown",
  () => {

    const now=
      performance.now();

    if(
      now-
      titleTapStart>
      4000
    ){

      titleTapCount=
        0;

      titleTapStart=
        now;

    }

    if(
      titleTapCount===
      0
    ){

      titleTapStart=
        now;

    }

    titleTapCount++;

    if(
      titleTapCount>=
      7
    ){

      titleTapCount=
        0;

      openAdminLogin();

    }

  }
);

/* =========================================================
   v63 모바일 입력 포털

   모바일에서는 기존 게임 화면의 입력칸을 직접 편집하지 않는다.
   별도의 최상위 입력 필드에서 편집한 뒤 원래 필드로 값을 전달한다.
   이 방식은 게임의 overlay/touch-action/동기화 로직과 입력을 분리한다.
========================================================= */

const MOBILE_TEXT_BRIDGE_IDS=[
  "nicknameInput",
  "resetNicknameInput",
  "deleteAccountConfirmInput",
  "adminPasswordInput"
];

const mobileTextPortal=$("mobileTextPortal");
const mobileTextPortalField=$("mobileTextPortalField");
const mobileTextPortalLabel=$("mobileTextPortalLabel");
const mobileTextPortalCancel=$("mobileTextPortalCancel");
const mobileTextPortalDone=$("mobileTextPortalDone");

let mobileTextPortalTarget=null;
let mobileTextPortalOriginalValue="";

function mobileTextPortalTitle(target){

  if(
    target.id==="nicknameInput"
  ){
    return "닉네임 입력";
  }

  if(
    target.id==="deleteAccountConfirmInput"
  ){
    return "계정 삭제 확인";
  }

  if(
    target.id==="resetNicknameInput"
  ){
    return "초기화 확인 닉네임 입력";
  }

  return (
    target.placeholder ||
    "텍스트 입력"
  );

}

function closeMobileTextPortal(){

  mobileTextPortal.classList.remove(
    "open"
  );

  mobileTextPortal.setAttribute(
    "aria-hidden",
    "true"
  );

  mobileTextPortalTarget=null;

}

function commitMobileTextPortal(){

  const target=
    mobileTextPortalTarget;

  if(
    !target
  ){
    closeMobileTextPortal();
    return;
  }

  target.value=
    mobileTextPortalField.value;

  target.dispatchEvent(
    new Event(
      "input",
      {
        bubbles:true
      }
    )
  );

  target.dispatchEvent(
    new Event(
      "change",
      {
        bubbles:true
      }
    )
  );

  closeMobileTextPortal();

}

function cancelMobileTextPortal(){

  if(
    mobileTextPortalTarget
  ){

    mobileTextPortalTarget.value=
      mobileTextPortalOriginalValue;

  }

  closeMobileTextPortal();

}

function openMobileTextPortal(target){

  if(
    !IS_MOBILE ||
    !target
  ){
    return;
  }

  mobileTextPortalTarget=
    target;

  mobileTextPortalOriginalValue=
    String(
      target.value ||
      ""
    );

  const targetType=
    target.type==="password"
      ?
      "password"
      :
      (
        target.type==="email"
          ?
          "email"
          :
          "text"
      );

  mobileTextPortalField.type=
    targetType;

  mobileTextPortalField.value=
    mobileTextPortalOriginalValue;

  mobileTextPortalField.maxLength=
    Number.isFinite(
      Number(
        target.maxLength
      )
    ) &&
    target.maxLength>
    0
      ?
      target.maxLength
      :
      524288;

  mobileTextPortalField.inputMode=
    target.inputMode ||
    (
      targetType==="email"
        ?
        "email"
        :
        "text"
    );

  mobileTextPortalField.autocomplete=
    target.autocomplete ||
    "off";

  mobileTextPortalField.name=
    target.name ||
    target.id ||
    "text";

  mobileTextPortalLabel.textContent=
    mobileTextPortalTitle(
      target
    );

  mobileTextPortal.classList.add(
    "open"
  );

  mobileTextPortal.setAttribute(
    "aria-hidden",
    "false"
  );

  /*
    반드시 사용자의 실제 클릭 이벤트 안에서 동기적으로 focus한다.
    setTimeout/requestAnimationFrame을 사용하지 않아 모바일 브라우저의
    user activation이 끊기지 않도록 한다.
  */
  mobileTextPortalField.focus();

  try{

    const end=
      mobileTextPortalField.value.length;

    mobileTextPortalField.setSelectionRange(
      end,
      end
    );

  }catch{}

}

if(
  IS_MOBILE
){

  for(
    const id of
    MOBILE_TEXT_BRIDGE_IDS
  ){

    const field=
      document.getElementById(
        id
      );

    if(
      !field
    ){
      continue;
    }

    field.classList.add(
      "mobile-bridged-input"
    );

    /*
      원래 입력칸은 표시용으로만 사용한다.
      모바일 네이티브 키보드는 포털 필드 하나만 담당한다.
    */
    field.readOnly=
      true;

    field.addEventListener(
      "click",
      event => {

        event.preventDefault();

        openMobileTextPortal(
          field
        );

      }
    );

  }

}

mobileTextPortalDone.addEventListener(
  "click",
  commitMobileTextPortal
);

mobileTextPortalCancel.addEventListener(
  "click",
  cancelMobileTextPortal
);

mobileTextPortal.addEventListener(
  "click",
  event => {

    if(
      event.target===
      mobileTextPortal
    ){

      cancelMobileTextPortal();

    }

  }
);

mobileTextPortalField.addEventListener(
  "keydown",
  event => {

    if(
      event.isComposing
    ){
      return;
    }

    if(
      event.key===
      "Enter"
    ){

      event.preventDefault();

      commitMobileTextPortal();

    }

  }
);


/* =========================================================
   키보드
========================================================= */

function isEditableInputTarget(target){

  return Boolean(
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    target?.isContentEditable
  );

}

addEventListener(
  "keydown",
  event => {

    if(
      isEditableInputTarget(
        event.target
      )
    ){

      return;

    }

    input.keys.add(
      event.code
    );

    if(
      event.code===
      "KeyE"
    ){

      setAuto(
        !autoMode
      );

    }

    if(
      event.code===
      "KeyQ"
    ){

      useUltimate();

    }

    if(
      event.code===
      "KeyF"
    ){
      useMelee();
    }

    if(
      event.code===
      "ShiftLeft" ||
      event.code===
      "ShiftRight"
    ){

      dash();

    }

    if(
      event.code===
      "Escape"
    ){

      togglePause();

    }

  }
);

addEventListener(
  "keyup",
  event => {

    if(
      isEditableInputTarget(
        event.target
      )
    ){
      return;
    }

    input.keys.delete(
      event.code
    );

  }
);

/* =========================================================
   마우스
========================================================= */

canvas.addEventListener(
  "pointermove",
  event => {

    if(
      IS_MOBILE ||
      !player
    ){

      return;

    }

    const world=
      screenToWorld(
        event.clientX,
        event.clientY
      );

    const dx=
      world.x-
      player.x;

    const dy=
      world.y-
      player.y;

    const length=
      Math.hypot(
        dx,
        dy
      ) ||
      1;

    input.aimX=
      dx/
      length;

    input.aimY=
      dy/
      length;

  }
);

canvas.addEventListener(
  "pointerdown",
  () => {

    if(
      !IS_MOBILE
    ){

      input.firing=
        true;

    }

  }
);

addEventListener(
  "pointerup",
  () => {

    if(
      !IS_MOBILE
    ){

      input.firing=
        false;

    }

  }
);

/* =========================================================
   모바일 스틱
========================================================= */

function bindStick(
  element,
  moveCallback,
  releaseCallback
){

  /*
    v69:
    모바일 스틱 요소가 없거나 잘못된 객체여도
    게임 전체 JavaScript가 중단되지 않도록 방어한다.
  */
  if(
    !element ||
    typeof element.addEventListener!==
      "function"
  ){
    console.warn(
      "모바일 스틱 요소를 찾지 못했습니다.",
      element
    );

    return;
  }

  const knob=
    element.querySelector(
      ".stick-knob"
    );

  if(
    !knob
  ){
    console.warn(
      "모바일 스틱 knob 요소를 찾지 못했습니다.",
      element
    );

    return;
  }

  let pointer=
    null;

  function move(
    event
  ){

    if(
      pointer!==
      event.pointerId
    ){
      return;
    }

    const rect=
      element.getBoundingClientRect();

    if(
      !rect.width ||
      !rect.height
    ){
      return;
    }

    let dx=
      event.clientX-
      (
        rect.left+
        rect.width/
        2
      );

    let dy=
      event.clientY-
      (
        rect.top+
        rect.height/
        2
      );

    const max=
      Math.max(
        1,
        rect.width*
        .34
      );

    const length=
      Math.hypot(
        dx,
        dy
      );

    if(
      length>
      max
    ){
      dx *=
        max/
        length;

      dy *=
        max/
        length;
    }

    knob.style.transform=
      `translate(${dx}px,${dy}px)`;

    if(
      typeof moveCallback===
      "function"
    ){
      moveCallback(
        dx/
        max,
        dy/
        max
      );
    }
  }

  function startPointer(
    event
  ){

    pointer=
      event.pointerId;

    try{
      element.setPointerCapture(
        pointer
      );
    }catch{}

    move(
      event
    );
  }

  function end(
    event
  ){

    if(
      pointer!==
      event.pointerId
    ){
      return;
    }

    try{
      if(
        element.hasPointerCapture?.(
          pointer
        )
      ){
        element.releasePointerCapture(
          pointer
        );
      }
    }catch{}

    pointer=
      null;

    knob.style.transform=
      "";

    if(
      typeof releaseCallback===
      "function"
    ){
      releaseCallback();
    }
  }

  /*
    반드시 addEventListener를 사용한다.
    이전 배포본의 addEventListener 오타로 게임이 시작 전에 중단된 문제 수정.
  */
  element.addEventListener(
    "pointerdown",
    startPointer,
    {
      passive:true
    }
  );

  element.addEventListener(
    "pointermove",
    move,
    {
      passive:true
    }
  );

  element.addEventListener(
    "pointerup",
    end,
    {
      passive:true
    }
  );

  element.addEventListener(
    "pointercancel",
    end,
    {
      passive:true
    }
  );

  element.addEventListener(
    "lostpointercapture",
    event => {

      if(
        pointer===
        event.pointerId
      ){
        pointer=
          null;

        knob.style.transform=
          "";

        if(
          typeof releaseCallback===
          "function"
        ){
          releaseCallback();
        }
      }

    },
    {
      passive:true
    }
  );

}

bindStick(

  $("moveStick"),

  (
    x,
    y
  ) => {

    input.moveX=
      x;

    input.moveY=
      y;

  },

  () => {

    input.moveX=
      0;

    input.moveY=
      0;

  }

);

bindStick(

  $("aimStick"),

  (
    x,
    y
  ) => {

    const length=
      Math.hypot(
        x,
        y
      );

    if(
      length>
      .1
    ){

      input.aimX=
        x/
        length;

      input.aimY=
        y/
        length;

      input.firing=
        true;

    }

  },

  () => {

    input.firing=
      false;

  }

);


/* =========================================================
   LAST WAVE v63 · 로그라이크 확장 모듈

   추가 시스템
   1) 엘리트 변이 5종
   2) 랜덤 이벤트 웨이브
   3) 긴급 보급 상자
   4) 선택형 저주 보상
   5) 적/엘리트 도감
   6) 안정화된 선택형 웨이브 경로
   7) 한국 시간 기준 매일 자동 변경되는 일일 챌린지

   멀티플레이는 기존 네트워크 동기화와 충돌하지 않도록
   신규 전투 변이 시스템을 적용하지 않고 기존 규칙을 유지한다.
========================================================= */

const V56_ELITE_VARIANTS={
  frenzy:{name:"광폭",icon:"⚡",desc:"이동 속도가 매우 빠른 엘리트",color:"#ff786e"},
  giant:{name:"거인",icon:"◆",desc:"거대하고 체력이 매우 높은 엘리트",color:"#ffbe63"},
  splitter:{name:"분열",icon:"✣",desc:"죽으면 작은 감염체 둘로 분열",color:"#b98cff"},
  volatile:{name:"폭발",icon:"✹",desc:"죽을 때 주변 생존자에게 폭발 피해",color:"#ff8951"},
  regen:{name:"재생",icon:"✚",desc:"전투 중 체력을 천천히 회복",color:"#72ef9e"}
};

const V56_WAVE_EVENTS=[
  {
    id:"bloodMoon",
    name:"블러드 문",
    desc:"적 수 +35% · 체력 +15% · 점수 +50%",
    countMult:1.35,
    hpMult:1.15,
    speedMult:1.08,
    scoreMult:1.5,
    eliteChance:.06,
    supplyChance:.012
  },
  {
    id:"titanMarch",
    name:"거인의 습격",
    desc:"거인 변이 출현 급증 · 적 체력 +25% · 점수 +40%",
    countMult:.9,
    hpMult:1.25,
    speedMult:.94,
    scoreMult:1.4,
    eliteChance:.22,
    forcedVariant:"giant",
    forcedVariantChance:.62,
    supplyChance:.012
  },
  {
    id:"eliteHunt",
    name:"엘리트 사냥",
    desc:"엘리트 출현 확률 대폭 증가 · 점수 +45%",
    countMult:1.05,
    hpMult:1.08,
    speedMult:1.04,
    scoreMult:1.45,
    eliteChance:.4,
    supplyChance:.018
  },
  {
    id:"frenzyNight",
    name:"폭주 감염",
    desc:"적 속도 +28% · 적 수 +20% · 점수 +55%",
    countMult:1.2,
    hpMult:1,
    speedMult:1.28,
    scoreMult:1.55,
    eliteChance:.11,
    forcedVariant:"frenzy",
    forcedVariantChance:.35,
    supplyChance:.012
  },
  {
    id:"supplyRush",
    name:"긴급 보급 작전",
    desc:"보급 상자 출현 급증 · 적 수 +15% · 점수 +20%",
    countMult:1.15,
    hpMult:1,
    speedMult:1,
    scoreMult:1.2,
    eliteChance:.05,
    supplyChance:.12,
    startingSupplies:2
  }
];

const V56_CURSES=[
  {
    id:"bloodContract",
    name:"피의 계약",
    boon:"공격력 +35%",
    bane:"최대 체력 -20%",
    apply(target){
      target.buffs.damage+=.35;
      target.maxHp=Math.max(30,Math.round(target.maxHp*.8));
      target.hp=Math.min(target.hp,target.maxHp);
    }
  },
  {
    id:"rapidHunger",
    name:"광기의 탄창",
    boon:"공격 속도 +32%",
    bane:"공격력 -10%",
    apply(target){
      target.buffs.rate+=.32;
      target.buffs.damage-=.1;
    }
  },
  {
    id:"piercingDebt",
    name:"관통의 대가",
    boon:"관통 +2",
    bane:"이동 속도 -12%",
    apply(target){
      target.buffs.pierce+=2;
      target.speed*=.88;
    }
  },
  {
    id:"gamblersEye",
    name:"도박사의 눈",
    boon:"치명타 확률 +18%",
    bane:"최대 체력 -15%",
    apply(target){
      target.buffs.crit+=.18;
      target.maxHp=Math.max(30,Math.round(target.maxHp*.85));
      target.hp=Math.min(target.hp,target.maxHp);
    }
  },
  {
    id:"ironOath",
    name:"철의 맹세",
    boon:"최대 체력 +45",
    bane:"이동 속도 -15%",
    apply(target){
      target.maxHp+=45;
      target.hp+=45;
      target.speed*=.85;
    }
  },
  {
    id:"hollowMagazine",
    name:"공허 탄창",
    boon:"공격력 +50%",
    bane:"공격 속도 -20%",
    apply(target){
      target.buffs.damage+=.5;
      target.buffs.rate-=.2;
    }
  },
  {
    id:"runnerCurse",
    name:"도망자의 저주",
    boon:"이동 속도 +25%",
    bane:"공격력 -15%",
    apply(target){
      target.speed*=1.25;
      target.buffs.damage-=.15;
    }
  },
  {
    id:"frenzyPact",
    name:"폭주의 서약",
    boon:"공격력 +20% · 공격 속도 +20%",
    bane:"최대 체력 -18%",
    apply(target){
      target.buffs.damage+=.2;
      target.buffs.rate+=.2;
      target.maxHp=Math.max(30,Math.round(target.maxHp*.82));
      target.hp=Math.min(target.hp,target.maxHp);
    }
  }
];

const V56_SUPPLY_TYPES=[
  {id:"heal",name:"응급 치료",icon:"+"},
  {id:"shield",name:"방호 장비",icon:"◇"},
  {id:"overdrive",name:"오버드라이브",icon:"⚡"},
  {id:"shockwave",name:"충격파",icon:"◎"},
  {id:"cache",name:"긴급 자금",icon:"₩"}
];

const v56State={
  supplies:[],
  tempBuffs:[],
  currentEvent:null,
  activeCurses:[],
  curseHandledWaves:new Set(),
  routeChoicesWave:-1,
  routeChoices:[],
  daily:null,
  dailyGoalCompleted:false,
  codexDirty:false,
  hudTimer:0,
  eventMessageWave:-1
};

function v56SystemsEnabled(){
  return gameMode!=="multi" && !multiplayer.active;
}

function v56KstDateKey(date=new Date()){
  const parts=new Intl.DateTimeFormat(
    "en-US",
    {timeZone:"Asia/Seoul",year:"numeric",month:"2-digit",day:"2-digit"}
  ).formatToParts(date);
  const map={};
  for(const part of parts){
    if(part.type!=="literal") map[part.type]=part.value;
  }
  return `${map.year}-${map.month}-${map.day}`;
}

function v56Pick(randomSource,list){
  return list[Math.floor(randomSource()*list.length)];
}

function v56BuildDailyChallenge(dateKey=v56KstDateKey()){
  const randomSource=seededRandom(stringHash(`LAST_WAVE_V57_DAILY_CONFIG|${dateKey}`));
  const titles=[
    "붉은 새벽","감염 폭풍","거인의 날","고립 작전","죽음의 행진",
    "최후의 보급","검은 비","황혼 사냥","광기의 밤","붕괴 전야"
  ];
  const hpOptions=[.9,1,1.15,1.3];
  const speedOptions=[.92,1,1.12,1.24];
  const countOptions=[.9,1.05,1.2,1.35];
  const eliteOptions=[.02,.06,.1,.16];
  const supplyOptions=[.005,.02,.045,.08];
  const scoreOptions=[1.15,1.3,1.5,1.7];
  const goalTypes=["wave","kills","score","time"];
  const goalType=v56Pick(randomSource,goalTypes);
  let goalTarget=20;
  if(goalType==="wave") goalTarget=18+Math.floor(randomSource()*13);
  if(goalType==="kills") goalTarget=300+Math.floor(randomSource()*6)*100;
  if(goalType==="score") goalTarget=15000+Math.floor(randomSource()*6)*5000;
  if(goalType==="time") goalTarget=8+Math.floor(randomSource()*8);

  return{
    dateKey,
    title:v56Pick(randomSource,titles),
    enemyHp:v56Pick(randomSource,hpOptions),
    enemySpeed:v56Pick(randomSource,speedOptions),
    enemyCount:v56Pick(randomSource,countOptions),
    eliteChance:v56Pick(randomSource,eliteOptions),
    supplyChance:v56Pick(randomSource,supplyOptions),
    scoreMult:v56Pick(randomSource,scoreOptions),
    goal:{type:goalType,target:goalTarget}
  };
}

function v56DailyGoalText(daily){
  if(!daily) return "";
  const goal=daily.goal;
  if(goal.type==="wave") return `W${goal.target} 도달`;
  if(goal.type==="kills") return `${formatNumber(goal.target)}킬 달성`;
  if(goal.type==="score") return `${formatNumber(goal.target)}점 달성`;
  return `${goal.target}분 생존`;
}

function v56DailyProgress(daily){
  if(!daily) return {value:0,target:1,text:""};
  const goal=daily.goal;
  if(goal.type==="wave") return {value:wave,target:goal.target,text:`W${wave} / W${goal.target}`};
  if(goal.type==="kills"){
    const value=player?.kills||0;
    return {value,target:goal.target,text:`${formatNumber(value)} / ${formatNumber(goal.target)}킬`};
  }
  if(goal.type==="score") return {value:score,target:goal.target,text:`${formatNumber(score)} / ${formatNumber(goal.target)}점`};
  const minutes=Math.floor(runTime/60);
  return {value:minutes,target:goal.target,text:`${minutes} / ${goal.target}분`};
}

function v56PercentDelta(value){
  const amount=Math.round((value-1)*100);
  return `${amount>=0?"+":""}${amount}%`;
}

function v56EnsureSaveData(){
  if(!save.enemyCodex || typeof save.enemyCodex!=="object" || Array.isArray(save.enemyCodex)){
    save.enemyCodex={};
  }
  if(!save.eliteCodex || typeof save.eliteCodex!=="object" || Array.isArray(save.eliteCodex)){
    save.eliteCodex={};
  }
  if(defaultSave.enemyCodex===undefined) defaultSave.enemyCodex={};
  if(defaultSave.eliteCodex===undefined) defaultSave.eliteCodex={};
}

function v56EnsureUi(){
  if(!document.getElementById("v56EventHud")){
    const hud=document.createElement("div");
    hud.id="v56EventHud";
    hud.innerHTML="<b></b><span></span>";
    document.body.append(hud);
  }

  const menuButtons=document.querySelector("#menu .menu-buttons");
  if(menuButtons && !document.getElementById("v56CodexButton")){
    const button=document.createElement("button");
    button.id="v56CodexButton";
    button.className="btn";
    button.type="button";
    button.textContent="적 도감";
    const helpButton=document.getElementById("helpButton");
    menuButtons.insertBefore(button,helpButton||null);
  }

  if(menuButtons && !document.getElementById("v56DailyCard")){
    const card=document.createElement("div");
    card.id="v56DailyCard";
    card.className="v56-daily-card";
    menuButtons.insertAdjacentElement("afterend",card);
  }

  if(!document.getElementById("v56Codex")){
    const overlay=document.createElement("div");
    overlay.id="v56Codex";
    overlay.className="overlay";
    overlay.innerHTML=`
      <div class="panel">
        <div class="eyebrow">FIELD ARCHIVE · v91</div>
        <h2>적 도감</h2>
        <p>처치한 적과 발견한 엘리트 변이가 영구 기록됩니다.</p>
        <div id="v56CodexGrid" class="v56-codex-grid"></div>
        <div class="actions"><button id="v56CodexClose" class="btn" type="button">닫기</button></div>
      </div>`;
    document.body.append(overlay);
  }

  if(!document.getElementById("v56CurseOverlay")){
    const overlay=document.createElement("div");
    overlay.id="v56CurseOverlay";
    overlay.className="overlay";
    overlay.innerHTML=`
      <div class="panel">
        <div class="eyebrow">FORBIDDEN OFFER · v91</div>
        <h2>저주받은 거래</h2>
        <p>강력한 힘에는 반드시 대가가 따릅니다. 하나를 선택하거나 거절할 수 있습니다.</p>
        <div id="v56CurseGrid" class="v56-curse-grid"></div>
        <div class="actions"><button id="v56CurseSkip" class="btn" type="button">거절하고 정비하기</button></div>
      </div>`;
    document.body.append(overlay);
  }

  const codexButton=document.getElementById("v56CodexButton");
  if(codexButton && !codexButton.dataset.bound){
    codexButton.dataset.bound="1";
    codexButton.addEventListener("click",()=>{
      v56RenderCodex();
      showOverlay(document.getElementById("v56Codex"));
    });
  }

  const codexClose=document.getElementById("v56CodexClose");
  if(codexClose && !codexClose.dataset.bound){
    codexClose.dataset.bound="1";
    codexClose.addEventListener("click",()=>hideOverlay(document.getElementById("v56Codex")));
  }
}

function v56RenderDailyPreview(announce=false){
  const card=document.getElementById("v56DailyCard");
  if(!card) return;
  const daily=v56BuildDailyChallenge();
  const mods=[
    `적 체력 ${v56PercentDelta(daily.enemyHp)}`,
    `적 속도 ${v56PercentDelta(daily.enemySpeed)}`,
    `적 수 ${v56PercentDelta(daily.enemyCount)}`,
    `엘리트 +${Math.round(daily.eliteChance*100)}%`,
    `보급 +${Math.round(daily.supplyChance*100)}%`,
    `점수 ×${daily.scoreMult.toFixed(2)}`
  ];
  card.innerHTML="";
  const title=document.createElement("h3");
  title.textContent=`오늘의 일일 도전 · ${daily.title}`;
  const date=document.createElement("p");
  date.textContent=`한국 시간 ${daily.dateKey} · 모든 플레이어가 같은 규칙과 시드를 사용합니다.`;
  const goal=document.createElement("p");
  goal.innerHTML=`<b>오늘의 목표:</b> ${v56DailyGoalText(daily)}`;
  const chips=document.createElement("div");
  chips.className="v56-daily-mods";
  for(const text of mods){
    const chip=document.createElement("span");
    chip.className="v56-chip";
    chip.textContent=text;
    chips.append(chip);
  }
  card.append(title,date,goal,chips);
  if(announce){
    showMessage(`DAILY · ${daily.title}`,v56DailyGoalText(daily));
  }
}

function v56CodexEnemyKey(enemy){
  if(enemy.boss) return `boss:${Math.max(0,Number(enemy.bossIndex)||0)}`;
  return `enemy:${enemy.type||"unknown"}`;
}

function v56RecordCodex(enemy){
  if(!enemy) return;
  v56EnsureSaveData();
  const key=v56CodexEnemyKey(enemy);
  const existing=save.enemyCodex[key]||{};
  const firstDiscovery=!existing.discovered;
  save.enemyCodex[key]={
    discovered:true,
    name:String(enemy.name||enemy.type||"알 수 없는 적").slice(0,80),
    kills:Math.max(0,Math.floor(Number(existing.kills)||0))+1,
    firstWave:existing.firstWave||wave,
    highestWave:Math.max(Number(existing.highestWave)||0,wave)
  };

  if(enemy.v56Variant && V56_ELITE_VARIANTS[enemy.v56Variant]){
    const variant=enemy.v56Variant;
    const current=save.eliteCodex[variant]||{};
    save.eliteCodex[variant]={
      discovered:true,
      kills:Math.max(0,Math.floor(Number(current.kills)||0))+1,
      firstWave:current.firstWave||wave,
      highestWave:Math.max(Number(current.highestWave)||0,wave)
    };
  }

  v56State.codexDirty=true;
  if(firstDiscovery){
    persist({cloudDelay:1200});
    v56State.codexDirty=false;
    if(!enemy.boss){
      showMessage("NEW ENEMY DISCOVERED",enemy.name||"새로운 감염체");
    }
  }
}

function v56FlushCodex(){
  if(!v56State.codexDirty) return;
  v56State.codexDirty=false;
  persist({cloudDelay:1800});
}

function v56RenderCodex(){
  v56EnsureSaveData();
  const grid=document.getElementById("v56CodexGrid");
  if(!grid) return;
  grid.innerHTML="";

  const enemyEntries=[
    ...Object.entries(ENEMY_TYPES).map(([id,data])=>({key:`enemy:${id}`,name:data.name,kind:"일반 감염체"})),
    ...BOSSES.map((data,index)=>({key:`boss:${index}`,name:data[0],kind:"보스"}))
  ];

  for(const item of enemyEntries){
    const record=save.enemyCodex[item.key];
    const card=document.createElement("div");
    card.className=`v56-codex-card${record?.discovered?"":" locked"}`;
    const title=document.createElement("h3");
    title.textContent=record?.discovered?item.name:"???";
    const type=document.createElement("p");
    type.textContent=item.kind;
    const stats=document.createElement("p");
    stats.textContent=record?.discovered
      ? `처치 ${formatNumber(record.kills||0)} · 최초 W${record.firstWave||0} · 최고 W${record.highestWave||0}`
      : "아직 처치하지 않았습니다.";
    card.append(title,type,stats);
    grid.append(card);
  }

  for(const [id,variant] of Object.entries(V56_ELITE_VARIANTS)){
    const record=save.eliteCodex[id];
    const card=document.createElement("div");
    card.className=`v56-codex-card${record?.discovered?"":" locked"}`;
    const title=document.createElement("h3");
    title.textContent=record?.discovered?`${variant.icon} ${variant.name} 변이`:"? 미발견 변이";
    const desc=document.createElement("p");
    desc.textContent=record?.discovered?variant.desc:"엘리트 감염체를 사냥해 발견하세요.";
    const stats=document.createElement("p");
    stats.textContent=record?.discovered
      ? `처치 ${formatNumber(record.kills||0)} · 최초 W${record.firstWave||0} · 최고 W${record.highestWave||0}`
      : "미발견";
    card.append(title,desc,stats);
    grid.append(card);
  }
}

function v56ResetRunState(){
  v56State.supplies.length=0;
  v56State.tempBuffs.length=0;
  v56State.currentEvent=null;
  v56State.activeCurses.length=0;
  v56State.curseHandledWaves=new Set();
  v56State.routeChoicesWave=-1;
  v56State.routeChoices=[];
  v56State.daily=null;
  v56State.dailyGoalCompleted=false;
  v56State.hudTimer=0;
  v56State.eventMessageWave=-1;
  const hud=document.getElementById("v56EventHud");
  if(hud) hud.classList.remove("show");
}

function v56CurrentModifiers(){
  let enemyHp=1;
  let enemySpeed=1;
  let enemyCount=1;
  let eliteChance=.045;
  let supplyChance=.012;
  let scoreMult=1;

  if(gameMode==="daily" && v56State.daily){
    enemyHp*=v56State.daily.enemyHp;
    enemySpeed*=v56State.daily.enemySpeed;
    enemyCount*=v56State.daily.enemyCount;
    eliteChance+=v56State.daily.eliteChance;
    supplyChance+=v56State.daily.supplyChance;
    scoreMult*=v56State.daily.scoreMult;
  }

  const event=v56State.currentEvent;
  if(event){
    enemyHp*=event.hpMult||1;
    enemySpeed*=event.speedMult||1;
    enemyCount*=event.countMult||1;
    eliteChance+=event.eliteChance||0;
    supplyChance+=event.supplyChance||0;
    scoreMult*=event.scoreMult||1;
  }

  const route=ROUTES[currentRoute];
  if(route?.v56SupplyChance) supplyChance+=route.v56SupplyChance;
  if(route?.v56EliteChance) eliteChance+=route.v56EliteChance;

  return{
    enemyHp:clamp(enemyHp,.55,3),
    enemySpeed:clamp(enemySpeed,.55,2.2),
    enemyCount:clamp(enemyCount,.6,2.4),
    eliteChance:clamp(eliteChance,0,.9),
    supplyChance:clamp(supplyChance,0,.35),
    scoreMult:clamp(scoreMult,1,4)
  };
}

function v56ChooseWaveEvent(nextWave){
  if(!v56SystemsEnabled() || nextWave<3) return null;
  const guaranteed=nextWave%5===0;
  const chance=gameMode==="daily"?.34:.22;
  if(!guaranteed && runRandom()>=chance) return null;
  return V56_WAVE_EVENTS[Math.floor(runRandom()*V56_WAVE_EVENTS.length)]||null;
}

function v56EnsureElite(enemy){
  if(enemy.elite) return;
  enemy.elite=true;
  enemy.maxHp*=1.5;
  enemy.hp=enemy.maxHp;
  enemy.damage*=1.15;
}

function v56ApplyEliteVariant(enemy,preferred=null){
  if(!enemy || enemy.dead || enemy.boss || enemy.v56Variant) return;
  v56EnsureElite(enemy);
  const ids=Object.keys(V56_ELITE_VARIANTS);
  const variant=preferred&&V56_ELITE_VARIANTS[preferred]
    ? preferred
    : ids[Math.floor(runRandom()*ids.length)];
  enemy.v56Variant=variant;

  if(variant==="frenzy"){
    enemy.speed*=1.5;
    enemy.damage*=1.1;
  }else if(variant==="giant"){
    enemy.maxHp*=1.65;
    enemy.hp=enemy.maxHp;
    enemy.radius*=1.32;
    enemy.speed*=.78;
    enemy.damage*=1.22;
  }else if(variant==="splitter"){
    enemy.maxHp*=1.18;
    enemy.hp=enemy.maxHp;
  }else if(variant==="volatile"){
    enemy.damage*=1.18;
  }else if(variant==="regen"){
    enemy.maxHp*=1.22;
    enemy.hp=enemy.maxHp;
    enemy.v56RegenPerSecond=Math.max(1,enemy.maxHp*.018);
  }
}

function v56ApplySpawnModifiers(enemy){
  if(!v56SystemsEnabled() || !enemy || enemy.v56Applied) return;
  const modifiers=v56CurrentModifiers();
  enemy.maxHp*=modifiers.enemyHp;
  enemy.hp*=modifiers.enemyHp;
  enemy.speed*=modifiers.enemySpeed;

  if(!enemy.boss){
    const event=v56State.currentEvent;
    let preferred=null;
    if(event?.forcedVariant && runRandom()<(event.forcedVariantChance||0)){
      preferred=event.forcedVariant;
      v56EnsureElite(enemy);
    }else if(!enemy.elite && runRandom()<modifiers.eliteChance){
      v56EnsureElite(enemy);
    }
    if(enemy.elite){
      v56ApplyEliteVariant(enemy,preferred);
    }
  }

  enemy.v56Applied=true;
}

function v56VariantDeath(enemy){
  if(!v56SystemsEnabled() || !enemy?.v56Variant) return;

  if(enemy.v56Variant==="volatile"){
    createExplosionVisual(enemy.x,enemy.y,125);
    for(const target of players.values()){
      if(!target || target.dead || target.downed) continue;
      const distance=Math.hypot(target.x-enemy.x,target.y-enemy.y);
      if(distance<=125){
        const falloff=Math.max(.35,1-distance/170);
        damagePlayer(target,enemy.damage*.9*falloff);
      }
    }
  }

  if(enemy.v56Variant==="splitter" && !enemy.v56SplitChild){
    for(let i=0;i<2 && enemies.length<getActiveEnemyCap();i++){
      const child={
        ...enemy,
        id:createId(),
        x:enemy.x+(i===0?-22:22),
        y:enemy.y+random(-14,14),
        radius:Math.max(9,enemy.radius*.62),
        maxHp:Math.max(8,enemy.maxHp*.24),
        hp:Math.max(8,enemy.maxHp*.24),
        speed:enemy.speed*1.22,
        damage:enemy.damage*.58,
        elite:false,
        boss:false,
        dead:false,
        v56Variant:null,
        v56Applied:true,
        v56SplitChild:true,
        burn:0,
        poison:0,
        slow:0,
        contactTimer:.3,
        shootTimer:1.2,
        skillTimer:2,
        hitFlash:0,
        textCooldown:0
      };
      enemies.push(child);
    }
  }
}

function v56SpawnSupply(x=null,y=null,forcedKind=null){
  if(!v56SystemsEnabled() || !player || v56State.supplies.length>=4) return;
  if(!Number.isFinite(x) || !Number.isFinite(y)){
    const angle=runRandom()*Math.PI*2;
    const distance=110+runRandom()*180;
    x=player.x+Math.cos(angle)*distance;
    y=player.y+Math.sin(angle)*distance;
  }
  const kind=forcedKind||V56_SUPPLY_TYPES[Math.floor(runRandom()*V56_SUPPLY_TYPES.length)]?.id||"heal";
  v56State.supplies.push({
    id:createId(),
    x,y,kind,
    life:18,
    maxLife:18,
    pulse:runRandom()*Math.PI*2
  });
}

function v56ApplyTemporaryBuff(target,damage,rate,duration){
  target.buffs.damage+=damage;
  target.buffs.rate+=rate;
  v56State.tempBuffs.push({targetId:target.id,damage,rate,expiresAt:runTime+duration});
}

function v56CollectSupply(supply){
  if(!player || !supply) return;
  const type=V56_SUPPLY_TYPES.find(item=>item.id===supply.kind);

  if(supply.kind==="heal"){
    player.hp=Math.min(player.maxHp,player.hp+player.maxHp*.42);
  }else if(supply.kind==="shield"){
    player.maxShield=Math.max(player.maxShield||0,30);
    player.shield=Math.min(player.maxShield,(player.shield||0)+30);
  }else if(supply.kind==="overdrive"){
    v56ApplyTemporaryBuff(player,.25,.32,10);
  }else if(supply.kind==="shockwave"){
    explosion(player.x,player.y,180,90+wave*9,player);
  }else if(supply.kind==="cache"){
    if(
      !multiplayer.active ||
      multiplayer.isHost
    ){
      money+=120+wave*22;

      if(
        multiplayer.active &&
        multiplayer.isHost
      ){
        broadcastSharedMoney(
          "supply_cache"
        );
      }
    }
  }

  playSfx("buy");
  addParticle({
    type:"shockwave",
    x:player.x,
    y:player.y,
    radius:90,
    color:"#8deaff",
    width:7,
    life:.55,
    maxLife:.55
  });
  showMessage("긴급 보급 획득",type?.name||"보급품");
}

function v56UpdateSystems(dt){
  if(!v56SystemsEnabled() || state!=="playing" || paused) return;

  for(let i=v56State.tempBuffs.length-1;i>=0;i--){
    const buff=v56State.tempBuffs[i];
    if(runTime<buff.expiresAt) continue;
    const target=players.get(buff.targetId);
    if(target){
      target.buffs.damage-=buff.damage;
      target.buffs.rate-=buff.rate;
    }
    v56State.tempBuffs.splice(i,1);
  }

  for(let i=v56State.supplies.length-1;i>=0;i--){
    const supply=v56State.supplies[i];
    supply.life-=dt;
    supply.pulse+=dt*3;
    if(supply.life<=0){
      v56State.supplies.splice(i,1);
      continue;
    }
    if(player && !player.dead && Math.hypot(player.x-supply.x,player.y-supply.y)<player.radius+28){
      v56State.supplies.splice(i,1);
      v56CollectSupply(supply);
    }
  }

  if(gameMode==="daily" && v56State.daily && !v56State.dailyGoalCompleted){
    const progress=v56DailyProgress(v56State.daily);
    if(progress.value>=progress.target){
      v56State.dailyGoalCompleted=true;
      showMessage("DAILY GOAL COMPLETE",v56DailyGoalText(v56State.daily));
    }
  }

  v56State.hudTimer-=dt;
  if(v56State.hudTimer<=0){
    v56State.hudTimer=.25;
    v56RenderEventHud();
  }
}

function v56DrawSupplies(){
  if(!v56SystemsEnabled() || !v56State.supplies.length) return;
  for(const supply of v56State.supplies){
    const p=project(supply.x,supply.y);
    const fade=clamp(supply.life/3,0,1);
    const pulse=1+Math.sin(supply.pulse)*.08;
    const type=V56_SUPPLY_TYPES.find(item=>item.id===supply.kind);
    ctx.save();
    ctx.globalAlpha=fade;
    ctx.translate(p.x,p.y);
    ctx.scale(pulse,pulse);
    ctx.shadowBlur=16;
    ctx.shadowColor="#6be6ff";
    ctx.fillStyle="#173744";
    ctx.strokeStyle="#8cecff";
    ctx.lineWidth=2;
    ctx.fillRect(-16,-14,32,28);
    ctx.strokeRect(-16,-14,32,28);
    ctx.fillStyle="#e9fbff";
    ctx.font="bold 17px sans-serif";
    ctx.textAlign="center";
    ctx.textBaseline="middle";
    ctx.fillText(type?.icon||"+",0,0);
    ctx.restore();
  }
}

function v56RenderEventHud(){
  const hud=document.getElementById("v56EventHud");
  if(!hud) return;
  if(state!=="playing" || !v56SystemsEnabled()){
    hud.classList.remove("show");
    return;
  }

  const title=hud.querySelector("b");
  const detail=hud.querySelector("span");
  const parts=[];
  let heading="";

  if(v56State.currentEvent){
    heading=v56State.currentEvent.name;
    parts.push(v56State.currentEvent.desc);
  }else if(gameMode==="daily" && v56State.daily){
    heading=`DAILY · ${v56State.daily.title}`;
  }

  if(gameMode==="daily" && v56State.daily){
    const progress=v56DailyProgress(v56State.daily);
    parts.push(`목표 ${progress.text}${v56State.dailyGoalCompleted?" · 완료":""}`);
  }

  if(v56State.activeCurses.length){
    parts.push(`저주 ${v56State.activeCurses.length}개`);
  }

  if(!heading && !parts.length){
    hud.classList.remove("show");
    return;
  }

  title.textContent=heading||"RUN MODIFIERS";
  detail.textContent=parts.join(" · ");
  hud.classList.add("show");
}

function v56RenderEliteBadge(enemy){
  if(!enemy?.v56Variant || enemy.dead) return;
  const variant=V56_ELITE_VARIANTS[enemy.v56Variant];
  if(!variant) return;
  const p=project(enemy.x,enemy.y,enemy.boss?70:48+enemy.radius*.25);
  ctx.save();
  ctx.font="bold 12px sans-serif";
  ctx.textAlign="center";
  ctx.fillStyle=variant.color;
  ctx.shadowBlur=8;
  ctx.shadowColor=variant.color;
  ctx.fillText(`${variant.icon} ${variant.name}`,p.x,p.y);
  ctx.restore();
}

function v56ShowCurseChoices(){
  const overlay=document.getElementById("v56CurseOverlay");
  const grid=document.getElementById("v56CurseGrid");
  const skip=document.getElementById("v56CurseSkip");
  if(!overlay || !grid || !skip){
    v56BaseOpenShop();
    return;
  }

  grid.innerHTML="";
  const choices=[];
  const unused=V56_CURSES.filter(curse=>!v56State.activeCurses.includes(curse.id));
  const pool=unused.length>=3?unused:V56_CURSES;
  while(choices.length<3 && choices.length<pool.length){
    const curse=pool[Math.floor(runRandom()*pool.length)];
    if(!choices.some(item=>item.id===curse.id)) choices.push(curse);
  }

  const finish=()=>{
    hideOverlay(overlay);
    v56BaseOpenShop();
  };

  for(const curse of choices){
    const card=document.createElement("div");
    card.className="v56-curse-card";
    const title=document.createElement("h3");
    title.textContent=curse.name;
    const boon=document.createElement("p");
    boon.className="boon";
    boon.textContent=`보상 · ${curse.boon}`;
    const bane=document.createElement("p");
    bane.className="bane";
    bane.textContent=`대가 · ${curse.bane}`;
    const button=document.createElement("button");
    button.className="btn primary";
    button.type="button";
    button.textContent="계약한다";
    button.addEventListener("click",()=>{
      if(player){
        curse.apply(player);
        v56State.activeCurses.push(curse.id);
        showMessage("저주받은 계약",`${curse.name} · ${curse.boon}`);
      }
      finish();
    },{once:true});
    card.append(title,boon,bane,button);
    grid.append(card);
  }

  skip.onclick=finish;
  showOverlay(overlay);
}

/* 기존 경로 데이터를 v63 보급/엘리트 시스템과 연결한다. */
ROUTES.safe.desc="안정적인 감염 구역 · 적 -20% · 보상 -10%";
ROUTES.safe.v56SupplyChance=.005;
ROUTES.supply.desc="보급 상자 출현 증가 · 보상 +35%";
ROUTES.supply.v56SupplyChance=.075;
ROUTES.infected.desc="적 +25% · 보상 +25% · 엘리트 확률 증가";
ROUTES.infected.v56EliteChance=.07;
ROUTES.elite.desc="다음 웨이브 ELITE · 보상 +50%";
ROUTES.elite.v56EliteChance=.18;
ROUTES.boss.desc="추가 보스 출현 · 보상 +70%";

/* 한 상점 세션 안에서 경로 후보가 다시 랜덤화되지 않도록 교체한다. */
renderRoutes=function(){
  const grid=document.getElementById("routeGrid");
  if(!grid) return;
  grid.innerHTML="";
  const ids=Object.keys(ROUTES);

  if(v56State.routeChoicesWave!==wave || !v56State.routeChoices.length){
    v56State.routeChoicesWave=wave;
    v56State.routeChoices=[];
    while(v56State.routeChoices.length<3 && v56State.routeChoices.length<ids.length){
      const id=ids[Math.floor(runRandom()*ids.length)];
      if(!v56State.routeChoices.includes(id)) v56State.routeChoices.push(id);
    }
    if(!v56State.routeChoices.includes(selectedRoute)){
      selectedRoute=v56State.routeChoices[0]||"safe";
    }
  }

  for(const id of v56State.routeChoices){
    const route=ROUTES[id];
    const card=document.createElement("div");
    card.className=`card${selectedRoute===id?" v56-route-selected":""}`;
    const title=document.createElement("h3");
    title.textContent=`${selectedRoute===id?"✓ ":""}${route.name}`;
    const description=document.createElement("p");
    description.textContent=route.desc;
    const tag=document.createElement("span");
    tag.className="v56-route-tag";
    tag.textContent=id==="safe"?"낮은 위험":id==="supply"?"보급 특화":id==="infected"?"고위험 고보상":id==="elite"?"엘리트 특화":"보스 특화";
    const button=document.createElement("button");
    button.className=selectedRoute===id?"btn gold-btn":"btn";
    button.type="button";
    button.textContent=selectedRoute===id?"선택됨":"이 경로 선택";
    button.disabled=selectedRoute===id;
    button.addEventListener("click",()=>{
      selectedRoute=id;
      renderRoutes();
    });
    card.append(title,description,tag,document.createElement("br"),button);
    grid.append(card);
  }
};

/* 클라우드 프로필에도 도감 데이터를 안전하게 포함한다. */
const v56BaseCloudProfilePayload=cloudProfilePayload;
cloudProfilePayload=function(){
  const payload=v56BaseCloudProfilePayload();
  return{
    ...payload,
    enemyCodex:JSON.parse(JSON.stringify(save.enemyCodex||{})),
    eliteCodex:JSON.parse(JSON.stringify(save.eliteCodex||{}))
  };
};

const v56BaseApplyCloudProfile=applyCloudProfile;
applyCloudProfile=function(profile){
  const changed=v56BaseApplyCloudProfile(profile);
  if(profile?.enemyCodex && typeof profile.enemyCodex==="object"){
    save.enemyCodex=JSON.parse(JSON.stringify(profile.enemyCodex));
  }
  if(profile?.eliteCodex && typeof profile.eliteCodex==="object"){
    save.eliteCodex=JSON.parse(JSON.stringify(profile.eliteCodex));
  }
  persist({cloud:false});
  return changed;
};

/* 핵심 함수는 원본을 보존하고 얇은 래퍼만 적용한다. */
const v56BaseStartRun=startRun;
startRun=function(mode="normal"){
  v56ResetRunState();
  if(mode==="daily"){
    v56State.daily=v56BuildDailyChallenge();
  }
  return v56BaseStartRun(mode);
};

const v56BaseStartWave=startWave;
startWave=function(){
  if(gameMode==="daily" && wave===0){
    v56State.daily=v56State.daily||v56BuildDailyChallenge();
    runRandom=seededRandom(stringHash(`LAST_WAVE_V57_DAILY_RUN|${v56State.daily.dateKey}`));
  }

  const nextWave=wave+1;
  v56State.currentEvent=v56ChooseWaveEvent(nextWave);
  v56State.routeChoicesWave=-1;
  v56State.routeChoices=[];

  const result=v56BaseStartWave();

  if(v56SystemsEnabled()){
    const modifiers=v56CurrentModifiers();
    spawnRemaining=Math.min(
      Math.max(0,getActiveEnemyCap()-5),
      Math.max(0,Math.round(spawnRemaining*modifiers.enemyCount))
    );

    for(const enemy of enemies){
      v56ApplySpawnModifiers(enemy);
    }

    const startingSupplies=v56State.currentEvent?.startingSupplies||0;
    for(let i=0;i<startingSupplies;i++) v56SpawnSupply();

    if(v56State.currentEvent && v56State.eventMessageWave!==wave){
      v56State.eventMessageWave=wave;
      showMessage(`⚠ ${v56State.currentEvent.name}`,v56State.currentEvent.desc);
    }else if(gameMode==="daily" && wave===1 && v56State.daily){
      showMessage(`DAILY · ${v56State.daily.title}`,v56DailyGoalText(v56State.daily));
    }
    v56RenderEventHud();
  }

  return result;
};

const v56BaseSpawnEnemy=spawnEnemy;
spawnEnemy=function(){
  const before=enemies.length;
  const result=v56BaseSpawnEnemy();
  if(v56SystemsEnabled() && enemies.length>before){
    for(let i=before;i<enemies.length;i++) v56ApplySpawnModifiers(enemies[i]);
  }
  return result;
};

const v56BaseUpdateEnemy=updateEnemy;
updateEnemy=function(enemy,dt){
  if(v56SystemsEnabled() && enemy?.v56Variant==="regen" && !enemy.dead && enemy.hp<enemy.maxHp){
    enemy.hp=Math.min(enemy.maxHp,enemy.hp+(enemy.v56RegenPerSecond||1)*dt);
  }
  return v56BaseUpdateEnemy(enemy,dt);
};

const v56BaseKillEnemy=killEnemy;
killEnemy=function(enemy,owner){
  if(!enemy || enemy.dead) return;
  const scoreBefore=score;
  const result=v56BaseKillEnemy(enemy,owner);

  if(enemy.dead && v56SystemsEnabled()){
    const modifiers=v56CurrentModifiers();
    const gained=Math.max(0,score-scoreBefore);
    if(gained>0 && modifiers.scoreMult>1){
      score+=Math.floor(gained*(modifiers.scoreMult-1));
    }

    v56RecordCodex(enemy);
    v56VariantDeath(enemy);

    if(!enemy.boss && v56State.supplies.length<4 && runRandom()<modifiers.supplyChance){
      v56SpawnSupply(enemy.x,enemy.y);
    }
  }

  return result;
};

const v56BaseCompleteWave=completeWave;
completeWave=function(){
  const result=v56BaseCompleteWave();
  v56FlushCodex();
  v56State.supplies.length=0;
  const hud=document.getElementById("v56EventHud");
  if(hud) hud.classList.remove("show");
  return result;
};

const v56BaseFinishRun=finishRun;
finishRun=async function(){
  v56FlushCodex();
  v56State.supplies.length=0;
  const result=await v56BaseFinishRun();
  v56RenderEventHud();
  return result;
};

const v56BaseOpenShop=openShop;

/*
  v66: 저주받은 거래/계약 시스템 제거.
  웨이브 완료 후 바로 일반 상점으로 이동한다.
*/
openShop=function(){
  return v56BaseOpenShop();
};

const v56BaseUpdate=update;
update=function(dt){
  const result=v56BaseUpdate(dt);
  v56UpdateSystems(dt);
  return result;
};

const v56BaseDrawEnemy=drawEnemy;
drawEnemy=function(enemy){
  const result=v56BaseDrawEnemy(enemy);
  if(v56SystemsEnabled()) v56RenderEliteBadge(enemy);
  return result;
};

const v56BaseDraw=draw;
draw=function(){
  const result=v56BaseDraw();
  v56DrawSupplies();
  return result;
};

v56EnsureSaveData();
v56EnsureUi();
v56RenderDailyPreview();
v56RenderCodex();

const v56DailyButton=document.getElementById("dailyButton");
if(v56DailyButton){
  v56DailyButton.addEventListener("click",()=>v56RenderDailyPreview(true));
}

let v56LastPreviewDate=v56KstDateKey();
setInterval(()=>{
  const key=v56KstDateKey();
  if(key!==v56LastPreviewDate){
    v56LastPreviewDate=key;
    v56RenderDailyPreview();
  }
},60000);


/* =========================================================
   v63 아이디/비밀번호 계정 시스템
========================================================= */

const ACCOUNT_AUTO_LOGIN_PREF_KEY="lastWaveAccountAutoLoginV63";
const ACCOUNT_LOCAL_SESSION_KEY="lastWaveAccountSessionV63";
const ACCOUNT_TAB_SESSION_KEY="lastWaveAccountTabSessionV63";

let currentAccountToken="";
let accountAutoLoginEnabled=localStorage.getItem(ACCOUNT_AUTO_LOGIN_PREF_KEY)!=="0";
let mobileAccountPortalMode="login";

const mobileAccountPortal=$("mobileAccountPortal");
const mobileAccountForm=$("mobileAccountForm");
const mobileAccountUsernameInput=$("mobileAccountUsernameInput");
const mobileAccountPasswordInput=$("mobileAccountPasswordInput");
const mobileAccountAutoLoginToggle=$("mobileAccountAutoLoginToggle");
const mobileAccountPortalTitle=$("mobileAccountPortalTitle");
const mobileAccountSubmitButton=$("mobileAccountSubmitButton");
const mobileAccountSwitchButton=$("mobileAccountSwitchButton");
const mobileAccountStatus=$("mobileAccountStatus");

function accountDisplayName(){
  return currentAccountUser?.username||"로그인 계정";
}

function setAccountIdError(message=""){
  if(ui.accountIdStatus) ui.accountIdStatus.textContent=message;
  if(mobileAccountStatus) mobileAccountStatus.textContent=message;
}

// 예전 방식 로그인이거나 통합 계정이 바뀌었으면 저장된 로그인을 쓰지 않는다.
function hubTokenValid(){
  if(!window.Hub) return true;
  const user=Hub.user();
  return Boolean(user&&localStorage.getItem("lastwave-hub-user")===user.id);
}
async function hubConnect(){
  const data=await Hub.lastWave();
  if(!Number(data.profileUpdatedAt)&&!Object.keys(data.profile||{}).length){
    data.profile=cloudProfilePayload();
    data.profileUpdatedAt=Date.now();
    await accountRequest("saveProfile",{profile:{...data.profile,updatedAt:data.profileUpdatedAt}},{token:data.token});
  }
  localStorage.setItem("lastwave-hub-user",Hub.user().id);
  storeAccountToken(data.token);
  applyCustomAccountPayload(data);
  return data;
}

function readStoredAccountToken(){
  if(!hubTokenValid()) return "";
  if(accountAutoLoginEnabled){
    return localStorage.getItem(ACCOUNT_LOCAL_SESSION_KEY)||sessionStorage.getItem(ACCOUNT_TAB_SESSION_KEY)||"";
  }
  localStorage.removeItem(ACCOUNT_LOCAL_SESSION_KEY);
  return sessionStorage.getItem(ACCOUNT_TAB_SESSION_KEY)||"";
}

function storeAccountToken(token){
  currentAccountToken=String(token||"");
  if(!currentAccountToken){
    localStorage.removeItem(ACCOUNT_LOCAL_SESSION_KEY);
    sessionStorage.removeItem(ACCOUNT_TAB_SESSION_KEY);
    return;
  }
  if(accountAutoLoginEnabled){
    localStorage.setItem(ACCOUNT_LOCAL_SESSION_KEY,currentAccountToken);
    sessionStorage.removeItem(ACCOUNT_TAB_SESSION_KEY);
  }else{
    sessionStorage.setItem(ACCOUNT_TAB_SESSION_KEY,currentAccountToken);
    localStorage.removeItem(ACCOUNT_LOCAL_SESSION_KEY);
  }
}

function syncAutoLoginToggleUi(){
  if(ui.accountAutoLoginToggle) ui.accountAutoLoginToggle.checked=accountAutoLoginEnabled;
  if(mobileAccountAutoLoginToggle) mobileAccountAutoLoginToggle.checked=accountAutoLoginEnabled;
}

function setAutoLoginEnabled(enabled){
  accountAutoLoginEnabled=Boolean(enabled);
  localStorage.setItem(ACCOUNT_AUTO_LOGIN_PREF_KEY,accountAutoLoginEnabled?"1":"0");
  if(currentAccountToken) storeAccountToken(currentAccountToken);
  else if(!accountAutoLoginEnabled) localStorage.removeItem(ACCOUNT_LOCAL_SESSION_KEY);
  syncAutoLoginToggleUi();
  updateAccountStatus(
    accountAutoLoginEnabled
      ? "자동 로그인 켜짐 · 이 브라우저에 로그인 정보가 저장됩니다."
      : "자동 로그인 꺼짐 · 브라우저 탭을 닫으면 다시 로그인해야 합니다.",
    "ok"
  );
}

async function accountRequest(action,payload={},options={}){
  const body={action,...payload};
  if(options.auth!==false){
    const token=options.token??currentAccountToken;
    if(token) body.token=token;
  }

  const response=await supabaseFetch(ACCOUNTS_URL,{
    method:"POST",
    headers:{
      "Content-Type":"application/json",
      "Accept":"application/json",
      apikey:SUPABASE_PUBLISHABLE_KEY
    },
    body:JSON.stringify(body),
    cache:"no-store"
  });

  const responseText=await response.text();
  let data={};
  if(responseText){
    try{data=JSON.parse(responseText);}catch{data={message:responseText};}
  }

  if(!response.ok||data?.ok===false){
    const error=new Error(data?.message||data?.error||`계정 서버 오류 · HTTP ${response.status}`);
    error.code=data?.code||"";
    error.status=response.status;
    throw error;
  }

  return data;
}

friendlyAuthError=function(error,action="요청"){
  if(isNetworkFetchError(error)) return "계정 서버에 연결하지 못했습니다. 인터넷 연결과 accounts Edge Function 배포 상태를 확인하세요.";
  const code=String(error?.code||"");
  if(code==="USERNAME_TAKEN") return "이미 사용 중인 아이디입니다. 다른 아이디로 다시 설정하세요.";
  if(code==="NICKNAME_TAKEN") return "이미 사용 중인 닉네임입니다. 다른 닉네임으로 다시 설정하세요.";
  if(code==="NICKNAME_LOCKED") return "이 계정은 이미 닉네임이 설정되어 변경할 수 없습니다.";
  if(code==="INVALID_CREDENTIALS") return "아이디 또는 비밀번호가 올바르지 않습니다.";
  if(code==="SESSION_INVALID") return "로그인 정보가 만료되었습니다. 다시 로그인하세요.";
  return String(error?.message||error||`${action} 실패`);
};

diagnoseSupabaseConnection=async function(){
  if(!navigator.onLine) return{ok:false,message:"기기가 오프라인 상태입니다."};
  try{
    const data=await accountRequest("health",{}, {auth:false});
    return{ok:true,message:`계정 서버 연결 가능 · ${data.version||GAME_VERSION}`};
  }catch(error){
    return{ok:false,message:friendlyAuthError(error,"연결 확인")};
  }
};

setAccountButtonsBusy=function(busy){
  accountActionBusy=Boolean(busy);
  for(const id of [
    "accountSignInButton","accountSignUpButton","accountConnectionButton","accountSyncButton",
    "accountSignOutButton","accountDeleteButton","mobileAccountSubmitButton","mobileAccountSwitchButton"
  ]){
    const element=$(id);
    if(element) element.disabled=accountActionBusy;
  }
};

const v63BaseCloudProfilePayload=cloudProfilePayload;
cloudProfilePayload=function(){
  const payload=v63BaseCloudProfilePayload();
  delete payload.nickname;
  delete payload.playerId;
  return payload;
};

const v63BaseApplyCloudProfile=applyCloudProfile;
applyCloudProfile=function(profile){
  const safeProfile=profile&&typeof profile==="object"?{...profile}:{};
  delete safeProfile.nickname;
  delete safeProfile.playerId;
  const changed=v63BaseApplyCloudProfile(safeProfile);
  if(currentAccountUser?.id) save.playerId=currentAccountUser.id;
  if(currentAccountUser?.nickname) save.nickname=currentAccountUser.nickname;
  persist({cloud:false});
  return changed;
};

function updateAccountIdentityUi(){
  const loggedIn=Boolean(currentAccountUser?.id);
  const lockedNickname=Boolean(currentAccountUser?.nickname);

  if(loggedIn){
    if(ui.accountUsernameInput&&document.activeElement!==ui.accountUsernameInput){
      ui.accountUsernameInput.value=currentAccountUser.username||"";
    }
    if(lockedNickname){
      save.nickname=currentAccountUser.nickname;
      ui.nicknameInput.value=currentAccountUser.nickname;
      ui.nicknameHud.textContent=currentAccountUser.nickname;
      ui.nicknameStatus.textContent=`닉네임 고정됨: ${currentAccountUser.nickname} · 변경할 수 없습니다.`;
    }else{
      save.nickname="";
      ui.nicknameInput.value="";
      ui.nicknameHud.textContent="SURVIVOR";
      ui.nicknameStatus.textContent="이 계정의 닉네임을 한 번 설정하세요. 설정 후에는 변경할 수 없습니다.";
    }
  }else{
    save.nickname="";
    ui.nicknameInput.value="";
    ui.nicknameHud.textContent="SURVIVOR";
    ui.nicknameStatus.textContent="닉네임을 설정하려면 먼저 계정에 로그인하세요.";
  }

  ui.nicknameInput.readOnly=!loggedIn||lockedNickname||IS_MOBILE;
  $("nicknameSaveButton").disabled=!loggedIn||lockedNickname;
  if(ui.accountPasswordInput) ui.accountPasswordInput.value="";
  persist({cloud:false});
}

function applyCustomAccountPayload(data){
  const account=data?.account;
  if(!account?.id) throw new Error("계정 서버 응답에 사용자 정보가 없습니다.");

  currentAccountUser={
    id:account.id,
    username:account.username||"",
    nickname:account.nickname||null
  };

  save.playerId=currentAccountUser.id;
  startCloudLease();

  if(data?.profile&&typeof data.profile==="object") applyCloudProfile(data.profile);

  save.cloudProfileUpdatedAt=Math.max(
    0,
    Number(data?.profileUpdatedAt)||Number(data?.profile?.updatedAt)||0
  );

  cloudLastPayloadSignature=cloudProfileSignature(cloudProfilePayload());
  cloudSyncReady=true;
  cloudSyncLastSuccessAt=Date.now();
  cloudSyncRetryAt=0;
  cloudSyncRetryDelay=0;
  startCloudPullLoop();
  updateAccountIdentityUi();

  ui.genderSelect.value=save.gender||"male";
  applyGraphicsMode(save.graphicsMode||"ultra");
  renderPetSelect();
  renderJobs();
  refreshProfileSummary();
  syncAudioSettingsUI();
}

scheduleCloudProfileSync=function(delay=CLOUD_SYNC_DEFAULT_DELAY){
  if(!cloudSyncReady||!currentAccountUser||!currentAccountToken) return;
  cloudSyncDirty=true;
  clearTimeout(cloudSyncTimer);

  const now=Date.now();
  const minWait=Math.max(0,CLOUD_SYNC_MIN_INTERVAL-(now-cloudSyncLastSuccessAt));
  const retryWait=Math.max(0,cloudSyncRetryAt-now);
  const wait=Math.max(Number(delay)||0,minWait,retryWait);

  cloudSyncTimer=setTimeout(()=>{
    syncCloudProfile().catch(error=>{
      cloudSyncLastError=error?.message||String(error);
      updateAccountStatus(`동기화 지연: ${cloudSyncLastError}`,"error");
    });
  },wait);
};

function clearCustomAccountSession(reason="로그아웃됨 · 이 기기에만 저장 중"){
  storeAccountToken("");
  currentAccountUser=null;
  cloudSyncReady=false;
  clearInterval(cloudPullTimer);
  clearTimeout(cloudSyncTimer);
  releaseCloudLease();
  save.playerId=save.localPlayerId;
  save.nickname="";
  save.cloudProfileUpdatedAt=0;
  cloudLastPayloadSignature="";
  persist({cloud:false});
  updateAccountIdentityUi();
  updateAccountStatus(reason,"offline");
}

syncCloudProfile=async function(options={}){
  if(!currentAccountUser||!currentAccountToken){
    if(options.throwIfOffline) throw new Error("저장 동기화를 사용하려면 먼저 로그인하세요.");
    return false;
  }

  const now=Date.now();
  if(cloudSyncRetryAt>now){
    if(options.throwIfOffline) throw new Error("잠시 후 다시 동기화하세요.");
    return false;
  }
  if(!acquireCloudLease()){
    if(options.throwIfOffline) throw new Error("같은 기기의 다른 Last Wave 탭이 계정 동기화를 처리 중입니다.");
    scheduleCloudProfileSync(12000);
    return false;
  }
  if(cloudSyncBusy){
    cloudSyncPending=true;
    cloudSyncDirty=true;
    return false;
  }

  const sinceLast=now-cloudSyncLastSuccessAt;
  if(cloudSyncLastSuccessAt&&sinceLast<CLOUD_SYNC_MIN_INTERVAL&&!options.force){
    scheduleCloudProfileSync(CLOUD_SYNC_MIN_INTERVAL-sinceLast);
    return false;
  }

  const payload=cloudProfilePayload();
  const signature=cloudProfileSignature(payload);
  if(signature&&signature===cloudLastPayloadSignature&&!options.force){
    cloudSyncDirty=false;
    return true;
  }

  cloudSyncBusy=true;
  cloudSyncDirty=false;

  try{
    const data=await accountRequest("saveProfile",{profile:payload});
    cloudSyncLastSuccessAt=Date.now();
    cloudSyncRetryAt=0;
    cloudSyncRetryDelay=0;
    cloudLastPayloadSignature=signature;
    save.cloudProfileUpdatedAt=Math.max(0,Number(data?.profileUpdatedAt)||Number(payload.updatedAt)||Date.now());
    persist({cloud:false});
    cloudSyncLastError="";
    updateAccountStatus(`동기화 완료 · ${accountDisplayName()} · ${new Date().toLocaleTimeString()}`,"ok");
    return true;
  }catch(error){
    cloudSyncDirty=true;
    if(error?.code==="SESSION_INVALID"){
      clearCustomAccountSession("로그인 정보가 만료되었습니다. 다시 로그인하세요.");
      if(options.throwIfOffline) throw error;
      return false;
    }
    if(isNetworkFetchError(error)){
      cloudSyncRetryDelay=cloudSyncRetryDelay
        ? Math.min(CLOUD_SYNC_MAX_BACKOFF,Math.max(30000,cloudSyncRetryDelay*2))
        : 30000;
      cloudSyncRetryAt=Date.now()+cloudSyncRetryDelay;
      scheduleCloudProfileSync(cloudSyncRetryDelay);
      if(options.throwIfOffline) throw new Error("네트워크 연결이 끊겨 로컬에는 저장했습니다. 연결 후 다시 동기화합니다.");
      return false;
    }
    throw error;
  }finally{
    cloudSyncBusy=false;
    if(cloudSyncPending||cloudSyncDirty){
      cloudSyncPending=false;
      scheduleCloudProfileSync();
    }
  }
};

pullCloudProfile=async function(options={}){
  if(!currentAccountUser||!currentAccountToken||cloudSyncBusy) return false;
  if(!acquireCloudLease()) return false;

  const now=Date.now();
  if(!options.force&&now-cloudLastPullAt<CLOUD_VISIBLE_PULL_MIN_INTERVAL) return false;
  cloudLastPullAt=now;

  let data;
  try{
    data=await accountRequest("me");
  }catch(error){
    if(error?.code==="SESSION_INVALID") clearCustomAccountSession("로그인 정보가 만료되었습니다. 다시 로그인하세요.");
    throw error;
  }

  if(data?.account){
    currentAccountUser={
      id:data.account.id,
      username:data.account.username||"",
      nickname:data.account.nickname||null
    };
  }

  const remoteUpdated=Math.max(0,Number(data?.profileUpdatedAt)||0);
  const localSynced=Math.max(0,Number(save.cloudProfileUpdatedAt)||0);
  if(data?.profile&&remoteUpdated>localSynced){
    applyCloudProfile(data.profile);
    save.cloudProfileUpdatedAt=remoteUpdated;
    updateAccountIdentityUi();
    refreshProfileSummary();
    renderPetSelect();
    renderJobs();
    updateAccountStatus("다른 기기의 최신 진행도를 동기화했습니다.","ok");
    return true;
  }

  updateAccountIdentityUi();
  return false;
};

loadAccountProfile=async function(user){
  if(!user){
    clearCustomAccountSession();
    return false;
  }
  return true;
};

function readAccountCredentials(){
  if(IS_MOBILE&&mobileAccountPortal?.classList.contains("open")){
    return{
      username:String(mobileAccountUsernameInput?.value||"").trim(),
      password:String(mobileAccountPasswordInput?.value||"")
    };
  }
  return{
    username:String(ui.accountUsernameInput?.value||"").trim(),
    password:String(ui.accountPasswordInput?.value||"")
  };
}

function syncMobileAccountValuesToMain(){
  if(ui.accountUsernameInput&&mobileAccountUsernameInput) ui.accountUsernameInput.value=mobileAccountUsernameInput.value;
  if(ui.accountPasswordInput&&mobileAccountPasswordInput) ui.accountPasswordInput.value=mobileAccountPasswordInput.value;
}

function openMobileAccountPortal(mode="login"){
  if(!IS_MOBILE||!mobileAccountPortal) return false;

  mobileAccountPortalMode=mode==="signup"?"signup":"login";
  mobileAccountPortalTitle.textContent=mobileAccountPortalMode==="signup"?"새 계정 만들기":"계정 로그인";
  mobileAccountSubmitButton.textContent=mobileAccountPortalMode==="signup"?"계정 만들기":"로그인";
  mobileAccountSwitchButton.textContent=mobileAccountPortalMode==="signup"?"기존 계정 로그인":"새 계정 만들기";
  mobileAccountPasswordInput.autocomplete=mobileAccountPortalMode==="signup"?"new-password":"current-password";
  mobileAccountUsernameInput.value=ui.accountUsernameInput?.value||"";
  mobileAccountPasswordInput.value=ui.accountPasswordInput?.value||"";
  setAccountIdError("");
  syncAutoLoginToggleUi();
  mobileAccountPortal.classList.add("open");
  mobileAccountPortal.setAttribute("aria-hidden","false");
  mobileAccountUsernameInput.focus();
  return true;
}

function closeMobileAccountPortal(){
  if(!mobileAccountPortal) return;
  syncMobileAccountValuesToMain();
  mobileAccountPortal.classList.remove("open");
  mobileAccountPortal.setAttribute("aria-hidden","true");
}

accountSignIn=async function(){
  return runAccountAction("로그인",async()=>{
    requireOnline();
    const {username,password}=readAccountCredentials();
    if(!username||!password) throw new Error("아이디와 비밀번호를 입력하세요.");
    setAccountIdError("");
    updateAccountStatus("로그인 중...","syncing");

    if(!window.Hub) throw new Error("계정 서버에 연결하지 못했습니다.");
    await Hub.login(username,password);
    const data=await hubConnect();

    if(ui.accountUsernameInput) ui.accountUsernameInput.value=data.account.username;
    if(mobileAccountUsernameInput) mobileAccountUsernameInput.value=data.account.username;
    if(ui.accountPasswordInput) ui.accountPasswordInput.value="";
    if(mobileAccountPasswordInput) mobileAccountPasswordInput.value="";
    closeMobileAccountPortal();
    updateAccountStatus(`로그인 완료 · ${data.account.username}`,"ok");
    return true;
  });
};

accountSignUp=async function(){
  return runAccountAction("계정 생성",async()=>{
    requireOnline();
    const {username,password}=readAccountCredentials();

    if(!window.Hub) throw new Error("계정 서버에 연결하지 못했습니다.");
    setAccountIdError("");
    updateAccountStatus("계정 생성 중...","syncing");

    try{
      await Hub.signup(username,password);
      const data=await hubConnect();

      if(ui.accountUsernameInput) ui.accountUsernameInput.value=data.account.username;
      if(mobileAccountUsernameInput) mobileAccountUsernameInput.value=data.account.username;
      if(ui.accountPasswordInput) ui.accountPasswordInput.value="";
      if(mobileAccountPasswordInput) mobileAccountPasswordInput.value="";
      closeMobileAccountPortal();
      updateAccountStatus(`계정 생성 완료 · ${data.account.username} · 이제 닉네임을 한 번 설정하세요.`,"ok");
      return true;
    }catch(error){
      if(error?.code==="taken") setAccountIdError("이미 사용 중인 아이디입니다. 다른 아이디로 다시 설정하세요.");
      throw error;
    }
  });
};

accountResendConfirmation=async function(){
  throw new Error("v63부터 이메일 인증을 사용하지 않습니다.");
};

accountConnectionCheck=async function(){
  return runAccountAction("연결 확인",async()=>{
    updateAccountStatus("계정 서버 연결 상태 확인 중...","syncing");
    const result=await diagnoseSupabaseConnection();
    if(!result.ok) throw new Error(result.message);
    updateAccountStatus(result.message,"ok");
    return true;
  });
};

accountSignOut=async function(){
  return runAccountAction("로그아웃",async()=>{
    if(currentAccountToken){
      try{await accountRequest("logout");}catch(error){console.warn("원격 로그아웃 처리 지연",error);}
    }
    if(window.Hub) await Hub.logout();
    clearCustomAccountSession("로그아웃 완료 · 이 기기의 로컬 진행도는 유지됩니다.");
    return true;
  });
};

saveNickname=async function(){
  if(!currentAccountUser?.id||!currentAccountToken){
    ui.nicknameStatus.textContent="먼저 계정에 로그인하세요.";
    return false;
  }
  if(currentAccountUser.nickname){
    ui.nicknameStatus.textContent=`닉네임은 ${currentAccountUser.nickname}(으)로 고정되어 변경할 수 없습니다.`;
    return false;
  }

  const nickname=safeText(ui.nicknameInput.value,16);
  if(nickname.length<2){
    ui.nicknameStatus.textContent="닉네임은 2~16자로 입력하세요.";
    return false;
  }

  ui.nicknameStatus.textContent="닉네임 중복 확인 중...";
  try{
    const data=await accountRequest("setNickname",{nickname});
    currentAccountUser.nickname=data.account.nickname;
    save.nickname=data.account.nickname;
    save.playerId=currentAccountUser.id;
    persist({cloud:false});
    updateAccountIdentityUi();
    ui.nicknameStatus.textContent=`닉네임 설정 완료: ${save.nickname} · 이제 변경할 수 없습니다.`;
    return true;
  }catch(error){
    if(error?.code==="NICKNAME_TAKEN"){
      ui.nicknameStatus.textContent="이미 사용 중인 닉네임입니다. 다른 닉네임으로 다시 설정하세요.";
      return false;
    }
    ui.nicknameStatus.textContent=`닉네임 설정 실패: ${friendlyAuthError(error,"닉네임 설정")}`;
    return false;
  }
};

syncRankingNicknameChange=async function(){return false;};

const v63BaseOpenMobileTextPortal=openMobileTextPortal;
openMobileTextPortal=function(target){
  if(target?.id==="nicknameInput"){
    if(!currentAccountUser){
      ui.nicknameStatus.textContent="먼저 계정에 로그인하세요.";
      return;
    }
    if(currentAccountUser.nickname){
      ui.nicknameStatus.textContent="이 계정의 닉네임은 이미 고정되어 변경할 수 없습니다.";
      return;
    }
  }
  return v63BaseOpenMobileTextPortal(target);
};

function openAccountDeleteDialog(){
  if(!currentAccountUser?.id||!currentAccountToken){
    updateAccountStatus("계정 삭제는 로그인한 상태에서만 가능합니다.","error");
    return;
  }
  ui.deleteExpectedAccountId.textContent=currentAccountUser.username;
  ui.deleteAccountConfirmInput.value="";
  ui.deleteAccountMatchText.textContent="현재 계정 아이디를 정확히 입력하면 삭제 버튼이 활성화됩니다.";
  $("accountDeleteConfirmButton").disabled=true;
  showOverlay(ui.accountDeleteOverlay);
}

function updateAccountDeleteMatchState(){
  const typed=String(ui.deleteAccountConfirmInput.value||"").trim().toLowerCase();
  const expected=String(currentAccountUser?.username||"").trim().toLowerCase();
  const matched=Boolean(expected&&typed===expected);
  $("accountDeleteConfirmButton").disabled=!matched;
  ui.deleteAccountMatchText.textContent=matched
    ? "아이디가 일치합니다. 계정 삭제 후에는 서버 데이터를 복구할 수 없습니다."
    : "현재 계정 아이디를 정확히 입력하세요.";
  ui.deleteAccountMatchText.style.color=matched?"#80efaa":"#9fb4bd";
}

async function performAccountDelete(){
  if(!currentAccountUser?.id||!currentAccountToken){
    hideOverlay(ui.accountDeleteOverlay);
    updateAccountStatus("로그인된 계정이 없습니다.","error");
    return false;
  }

  const confirmUsername=String(ui.deleteAccountConfirmInput.value||"").trim();
  if(confirmUsername.toLowerCase()!==String(currentAccountUser.username).toLowerCase()){
    updateAccountDeleteMatchState();
    return false;
  }

  $("accountDeleteConfirmButton").disabled=true;
  ui.deleteAccountMatchText.textContent="계정 삭제 처리 중...";
  await accountRequest("deleteAccount",{confirmUsername});

  clearCustomAccountSession("계정 삭제 완료 · 이 기기의 게임 진행도는 유지되었습니다.");
  hideOverlay(ui.accountDeleteOverlay);
  showMessage("계정 삭제 완료","게임 진행도는 이 기기에 남아 있습니다.");
  return true;
}

const v63BasePerformFullReset=performFullReset;
performFullReset=async function(){
  const accountNickname=currentAccountUser?.nickname||"";
  const result=await v63BasePerformFullReset();
  if(currentAccountUser?.id&&accountNickname){
    save.nickname=accountNickname;
    save.playerId=currentAccountUser.id;
    ui.nicknameInput.value=accountNickname;
    ui.nicknameHud.textContent=accountNickname;
    persist({cloud:false});
    updateAccountIdentityUi();
    await syncCloudProfile({throwIfOffline:true,force:true});
  }
  return result;
};

initializeAccountSync=async function(){
  syncAutoLoginToggleUi();
  currentAccountToken=readStoredAccountToken();

  if(!currentAccountToken){
    currentAccountUser=null;
    cloudSyncReady=false;
    save.playerId=save.localPlayerId;
    save.nickname="";
    persist({cloud:false});
    updateAccountIdentityUi();
    updateAccountStatus("로그인하지 않음 · 이 기기에만 저장 중","offline");
    return;
  }

  updateAccountStatus("저장된 로그인 확인 중...","syncing");
  try{
    const data=await accountRequest("me");
    applyCustomAccountPayload(data);
    updateAccountStatus(`자동 로그인 완료 · ${accountDisplayName()}`,"ok");
  }catch(error){
    clearCustomAccountSession(`자동 로그인 실패: ${friendlyAuthError(error,"자동 로그인")} · 다시 로그인하세요.`);
  }
};

if(ui.accountAutoLoginToggle){
  ui.accountAutoLoginToggle.addEventListener("change",()=>setAutoLoginEnabled(ui.accountAutoLoginToggle.checked));
}
if(mobileAccountAutoLoginToggle){
  mobileAccountAutoLoginToggle.addEventListener("change",()=>setAutoLoginEnabled(mobileAccountAutoLoginToggle.checked));
}
if(ui.accountUsernameInput){
  ui.accountUsernameInput.addEventListener("input",()=>setAccountIdError(""));
}

if(IS_MOBILE&&ui.accountUsernameInput&&ui.accountPasswordInput){
  ui.accountUsernameInput.readOnly=true;
  ui.accountPasswordInput.readOnly=true;
  ui.accountUsernameInput.addEventListener("click",()=>openMobileAccountPortal("login"));
  ui.accountPasswordInput.addEventListener("click",()=>openMobileAccountPortal("login"));
}

if(mobileAccountForm){
  mobileAccountForm.addEventListener("submit",event=>{
    event.preventDefault();
    const action=mobileAccountPortalMode==="signup"?accountSignUp:accountSignIn;
    action().catch(error=>{
      const label=mobileAccountPortalMode==="signup"?"계정 생성":"로그인";
      const message=friendlyAuthError(error,label);
      if(error?.code==="USERNAME_TAKEN") setAccountIdError(message);
      else if(mobileAccountStatus) mobileAccountStatus.textContent=message;
      updateAccountStatus(`${label} 실패: ${message}`,"error");
    });
  });
}
if(mobileAccountSwitchButton){
  mobileAccountSwitchButton.addEventListener("click",()=>openMobileAccountPortal(mobileAccountPortalMode==="signup"?"login":"signup"));
}
$("mobileAccountCancelButton").addEventListener("click",closeMobileAccountPortal);
mobileAccountPortal.addEventListener("click",event=>{if(event.target===mobileAccountPortal) closeMobileAccountPortal();});

ui.deleteAccountConfirmInput.addEventListener("input",updateAccountDeleteMatchState);
ui.deleteAccountConfirmInput.addEventListener("keydown",event=>{
  if(event.key==="Enter"&&!$("accountDeleteConfirmButton").disabled){
    performAccountDelete().catch(error=>{ui.deleteAccountMatchText.textContent=`계정 삭제 실패: ${friendlyAuthError(error,"계정 삭제")}`;});
  }
});
$("accountDeleteCancelButton").onclick=()=>hideOverlay(ui.accountDeleteOverlay);
$("accountDeleteConfirmButton").onclick=()=>performAccountDelete().catch(error=>{
  ui.deleteAccountMatchText.textContent=`계정 삭제 실패: ${friendlyAuthError(error,"계정 삭제")}`;
  $("accountDeleteConfirmButton").disabled=false;
});

$("nicknameSaveButton").onclick=()=>saveNickname();
$("nicknameInput").addEventListener("input",()=>{
  if(!currentAccountUser?.nickname) ui.nicknameStatus.textContent="";
});

syncAutoLoginToggleUi();


/* =========================================================
   초기화
========================================================= */

ui.nicknameInput.value=
  save.nickname;

ui.nicknameHud.textContent=
  save.nickname ||
  "SURVIVOR";

if(
  save.nickname
){

  ui.nicknameStatus.textContent=
    `현재 닉네임: ${save.nickname}`;

}

ui.genderSelect.value=
  save.gender ||
  "male";


/* =========================================================
   v73 · 통합 업데이트
   - 계정별 관리자 버튼 해금
   - 관리자 테스트 랭킹
   - 일일 챌린지 보상 / 일일 보상 상자
   - 낮/밤 환경 대비 / 자연스러운 안개
   - 소폭 난이도 증가
   - 초고퀄리티 기본 적용
   - 확장 BGM / 볼륨 / 일시정지 설정
========================================================= */

const V73_GRAPHICS_DEFAULT_VERSION=73;
const V73_AUDIO_DEFAULTS_VERSION=73;

/* ---------- 저장 데이터 마이그레이션 ---------- */

function v73NormalizeSaveData(){

  if(!Array.isArray(save.adminUnlockedAccountIds)){
    save.adminUnlockedAccountIds=[];
  }

  save.adminUnlockedAccountIds=[
    ...new Set(
      save.adminUnlockedAccountIds.filter(
        id =>
          typeof id==="string" &&
          isValidUuid(id)
      )
    )
  ];

  save.dailyChallengeRewardDate=
    typeof save.dailyChallengeRewardDate==="string"
      ? save.dailyChallengeRewardDate
      : "";

  save.dailyChestDate=
    typeof save.dailyChestDate==="string"
      ? save.dailyChestDate
      : "";

  if(
    Math.floor(
      Number(save.graphicsDefaultVersion)||
      0
    )<
    V73_GRAPHICS_DEFAULT_VERSION
  ){
    save.graphicsMode="ultra";
    save.graphicsDefaultVersion=V73_GRAPHICS_DEFAULT_VERSION;
  }

  if(
    Math.floor(
      Number(save.audioDefaultsVersion)||
      0
    )<
    V73_AUDIO_DEFAULTS_VERSION
  ){
    save.bgmVolume=Math.max(.52,Number(save.bgmVolume)||0);
    save.sfxVolume=Math.max(.82,Number(save.sfxVolume)||0);
    save.gunVolume=Math.max(.28,Number(save.gunVolume)||0);
    save.audioDefaultsVersion=V73_AUDIO_DEFAULTS_VERSION;
  }

}

v73NormalizeSaveData();
persist({cloud:false});

/* ---------- 클라우드 저장 확장 ---------- */

const v73BaseCloudProfilePayload=cloudProfilePayload;

cloudProfilePayload=function(){

  const payload=v73BaseCloudProfilePayload();

  return{
    ...payload,

    adminUnlockedAccountIds:[
      ...save.adminUnlockedAccountIds
    ],

    dailyChallengeRewardDate:
      save.dailyChallengeRewardDate||
      "",

    dailyChestDate:
      save.dailyChestDate||
      "",

    graphicsDefaultVersion:
      V73_GRAPHICS_DEFAULT_VERSION,

    audioDefaultsVersion:
      V73_AUDIO_DEFAULTS_VERSION,

    graphicsMode:
      save.graphicsMode||
      "ultra",

    bgmVolume:
      clamp(
        Number(save.bgmVolume??.52),
        0,
        1
      ),

    sfxVolume:
      clamp(
        Number(save.sfxVolume??.82),
        0,
        1
      ),

    gunVolume:
      clamp(
        Number(save.gunVolume??.28),
        0,
        1
      )
  };

};

const v73BaseApplyCloudProfile=applyCloudProfile;

applyCloudProfile=function(profile){

  const result=
    v73BaseApplyCloudProfile(
      profile
    );

  if(
    Array.isArray(
      profile?.adminUnlockedAccountIds
    )
  ){
    save.adminUnlockedAccountIds=[
      ...new Set(
        profile.adminUnlockedAccountIds.filter(
          id =>
            typeof id==="string" &&
            isValidUuid(id)
        )
      )
    ];
  }

  if(
    typeof profile?.dailyChallengeRewardDate===
    "string"
  ){
    save.dailyChallengeRewardDate=
      profile.dailyChallengeRewardDate;
  }

  if(
    typeof profile?.dailyChestDate===
    "string"
  ){
    save.dailyChestDate=
      profile.dailyChestDate;
  }

  if(
    Math.floor(
      Number(profile?.graphicsDefaultVersion)||
      0
    )<
    V73_GRAPHICS_DEFAULT_VERSION
  ){
    save.graphicsMode=
      "ultra";
  }

  save.graphicsDefaultVersion=
    V73_GRAPHICS_DEFAULT_VERSION;

  if(
    Math.floor(
      Number(profile?.audioDefaultsVersion)||
      0
    )<
    V73_AUDIO_DEFAULTS_VERSION
  ){
    save.bgmVolume=
      Math.max(
        .52,
        Number(save.bgmVolume)||
        0
      );

    save.sfxVolume=
      Math.max(
        .82,
        Number(save.sfxVolume)||
        0
      );

    save.gunVolume=
      Math.max(
        .28,
        Number(save.gunVolume)||
        0
      );
  }

  save.audioDefaultsVersion=
    V73_AUDIO_DEFAULTS_VERSION;

  v73NormalizeSaveData();
  persist({cloud:false});
  updateAdminButton();
  refreshDailyRewardUi();

  return result;

};

/* ---------- 관리자 계정 해금 ---------- */

function currentAdminAccountId(){

  return isValidUuid(
    currentAccountUser?.id
  )
    ?
    currentAccountUser.id
    :
    "";

}

function isAdminAccessUnlockedForCurrentAccount(){

  const id=
    currentAdminAccountId();

  return Boolean(
    id &&
    save.adminUnlockedAccountIds.includes(
      id
    )
  );

}

function unlockAdminAccessForCurrentAccount(){

  const id=
    currentAdminAccountId();

  if(!id){
    return false;
  }

  if(
    !save.adminUnlockedAccountIds.includes(
      id
    )
  ){
    save.adminUnlockedAccountIds.push(
      id
    );

    persist();
  }

  return true;

}

updateAdminButton=function(){

  const unlocked=
    isAdminAccessUnlockedForCurrentAccount();

  const menuButton=
    $("adminMenuAccessButton");

  if(menuButton){
    menuButton.style.display=
      "inline-flex";
  }

  const floating=
    $("adminFloatingButton");

  if(floating){
    const runVisible=
      state==="playing" ||
      state==="waveComplete";

    floating.style.display=
      runVisible &&
      (
        unlocked ||
        adminMode
      )
        ?
        "block"
        :
        "none";
  }

};

openAdminLogin=function(){

  pauseForAdminAccess();

  /*
    v73:
    계정에 버튼이 해금되어 있어도 관리자 패널을 열 때마다
    반드시 비밀번호를 다시 입력해야 한다.
  */
  adminMode=false;

  $("adminPasswordInput").value="";
  if(typeof v110RefreshVault==="function") v110RefreshVault();
  $("adminLoginStatus").textContent="";

  hideOverlay(
    ui.adminPanel
  );

  showOverlay(
    ui.adminLogin
  );

};

const v110AdminInput=$("adminPasswordInput");
const v110AdminLoginButton=$("adminLoginButton");
function v110RefreshVault(){
  v110AdminLoginButton.disabled=v110AdminInput.value.length!==8;
  v110AdminInput.classList.add("admin-vault-display");
}
document.querySelectorAll("#adminVaultKeypad [data-admin-key]").forEach(button=>{
  button.onclick=()=>{if(v110AdminInput.value.length<8)v110AdminInput.value+=button.dataset.adminKey;v110RefreshVault();};
});
document.querySelector('#adminVaultKeypad [data-admin-action="clear"]').onclick=()=>{v110AdminInput.value="";v110RefreshVault();};
document.querySelector('#adminVaultKeypad [data-admin-action="back"]').onclick=()=>{v110AdminInput.value=v110AdminInput.value.slice(0,-1);v110RefreshVault();};
v110RefreshVault();

loginAdmin=async function(){
  const password=v110AdminInput.value;
  if(password.length!==8) return;
  v110AdminLoginButton.disabled=true;
  $("adminLoginStatus").textContent="보안 서버에서 확인 중…";
  try{
    const response=await fetch(ADMIN_AUTH_URL,{
      method:"POST",
      headers:{"Content-Type":"application/json",apikey:SUPABASE_PUBLISHABLE_KEY},
      body:JSON.stringify({password})
    });
    const result=await response.json().catch(()=>({}));
    if(!response.ok||!result.ok){
      $("adminLoginStatus").textContent=response.status===429?"시도 횟수가 많습니다. 잠시 후 다시 시도하세요.":"비밀번호가 틀렸습니다.";
      v110AdminInput.value="";v110RefreshVault();return;
    }
    unlockAdminAccessForCurrentAccount();
    adminMode=true;updateAdminButton();hideOverlay(ui.adminLogin);openAdminPanel();
    showMessage("ADMIN MODE","관리자 인증 완료 · 관리자 기능을 사용한 기록은 일반 랭킹과 분리됩니다.");
  }catch(error){
    $("adminLoginStatus").textContent="인증 서버에 연결하지 못했습니다.";
    v110RefreshVault();
  }
};

closeAdminPanel=function(){

  hideOverlay(
    ui.adminPanel
  );

  adminMode=false;
  updateAdminButton();

  resumeAfterAdminClose();

};

$("adminLoginButton").onclick=
  loginAdmin;

$("adminPanelCloseButton").onclick=
  closeAdminPanel;

$("adminFloatingButton").onclick=
  openAdminLogin;

if(
  $("adminMenuAccessButton")
){
  $("adminMenuAccessButton").onclick=
    openAdminLogin;
}

/*
  로그인/로그아웃/클라우드 반영 시 현재 계정의 버튼 상태를 갱신한다.
*/
const v73BaseUpdateAccountIdentityUi=
  updateAccountIdentityUi;

updateAccountIdentityUi=function(){

  const result=
    v73BaseUpdateAccountIdentityUi();

  updateAdminButton();
  refreshDailyRewardUi();

  return result;

};

/* ---------- 일일 보상 ---------- */

function v73TodayKey(){

  if(
    typeof v56KstDateKey===
    "function"
  ){
    return v56KstDateKey();
  }

  return rankingDailyDateKey();

}

function v73DailyChallengeReward(){

  const prestigeBonus=
    getPrestigeBonuses()?.prismMultiplier||
    1;

  return{
    prism:
      Math.max(
        20,
        Math.floor(
          20*
          prestigeBonus
        )
      ),

    profileXp:
      200
  };

}

function grantDailyChallengeReward(){

  const today=
    v73TodayKey();

  if(
    save.dailyChallengeRewardDate===
    today
  ){
    return false;
  }

  const reward=
    v73DailyChallengeReward();

  save.prism=
    Math.max(
      0,
      Number(save.prism)||
      0
    )+
    reward.prism;

  save.profileXp=
    Math.max(
      0,
      Number(save.profileXp)||
      0
    )+
    reward.profileXp;

  save.dailyChallengeRewardDate=
    today;

  persist();
  refreshProfileSummary();
  renderJobs();
  refreshDailyRewardUi();

  playSfx("levelUp");

  showMessage(
    "일일 챌린지 보상 획득",
    `프리즘 +${reward.prism} · 프로필 XP +${reward.profileXp}`
  );

  return true;

}

function getDailyChestReward(){

  const today=
    v73TodayKey();

  const identity=
    currentAccountUser?.id ||
    save.localPlayerId ||
    "local";

  const randomSource=
    seededRandom(
      stringHash(
        `LAST_WAVE_V74_DAILY_CHEST|${today}|${identity}`
      )
    );

  let prism=
    8+
    Math.floor(
      randomSource()*
      11
    );

  let profileXp=
    90+
    Math.floor(
      randomSource()*
      131
    );

  const jackpot=
    randomSource();

  if(jackpot>.92){
    prism+=12;
    profileXp+=180;
  }else if(jackpot>.72){
    prism+=5;
    profileXp+=70;
  }

  return{
    prism,
    profileXp,
    jackpot:
      jackpot>.92
  };

}

function claimDailyChest(){

  const today=
    v73TodayKey();

  if(
    save.dailyChestDate===
    today
  ){
    showMessage(
      "오늘의 일일 보상 상자는 이미 열었습니다."
    );

    refreshDailyRewardUi();
    return;
  }

  const reward=
    getDailyChestReward();

  save.prism=
    Math.max(
      0,
      Number(save.prism)||
      0
    )+
    reward.prism;

  save.profileXp=
    Math.max(
      0,
      Number(save.profileXp)||
      0
    )+
    reward.profileXp;

  save.dailyChestDate=
    today;

  persist();
  refreshProfileSummary();
  renderJobs();
  refreshDailyRewardUi();

  playSfx(
    reward.jackpot
      ?
      "evolve"
      :
      "buy"
  );

  showMessage(
    reward.jackpot
      ?
      "🎁 일일 보상 상자 · 대박!"
      :
      "🎁 일일 보상 상자",

    `프리즘 +${reward.prism} · 프로필 XP +${reward.profileXp}`
  );

}

function refreshDailyRewardUi(){

  const today=
    v73TodayKey();

  const challengeClaimed=
    save.dailyChallengeRewardDate===
    today;

  const chestClaimed=
    save.dailyChestDate===
    today;

  const challengeCard=
    $("dailyChallengeRewardCard");

  const challengeStatus=
    $("dailyChallengeRewardStatus");

  if(challengeCard){
    challengeCard.classList.toggle(
      "claimed",
      challengeClaimed
    );
  }

  if(challengeStatus){
    const reward=
      v73DailyChallengeReward();

    challengeStatus.textContent=
      challengeClaimed
        ?
        `오늘 보상 수령 완료 · 프리즘 +${reward.prism} · 프로필 XP +${reward.profileXp}`
        :
        `오늘의 일일 도전을 완료하면 프리즘 +${reward.prism}, 프로필 XP +${reward.profileXp}를 자동 지급합니다.`;
  }

  const chestCard=
    $("dailyChestCard");

  const chestStatus=
    $("dailyChestStatus");

  const chestButton=
    $("dailyChestButton");

  const chestMenuButton=
    $("dailyChestMenuButton");

  const chestMenuButtonText=
    $("dailyChestMenuButtonText");

  if(chestCard){
    chestCard.classList.toggle(
      "claimed",
      chestClaimed
    );
  }

  if(chestStatus){
    chestStatus.textContent=
      chestClaimed
        ?
        "오늘의 상자를 열었습니다. 한국 시간 자정이 지나면 새 상자가 준비됩니다."
        :
        "오늘의 상자를 열 수 있습니다. 프리즘과 프로필 XP를 무작위로 획득합니다.";
  }

  if(chestButton){
    chestButton.disabled=
      chestClaimed;

    chestButton.textContent=
      chestClaimed
        ?
        "오늘 수령 완료"
        :
        "오늘의 상자 열기";
  }

  if(chestMenuButton){
    chestMenuButton.disabled=
      chestClaimed;

    chestMenuButton.setAttribute(
      "aria-label",
      chestClaimed
        ?
        "오늘의 상자 수령 완료"
        :
        "오늘의 일일 보상 상자 열기"
    );
  }

  if(chestMenuButtonText){
    chestMenuButtonText.textContent=
      chestClaimed
        ?
        "오늘 상자 수령 완료"
        :
        "오늘의 상자 열기";
  }

}

if(
  $("dailyChestButton")
){
  $("dailyChestButton").onclick=
    claimDailyChest;
}

if(
  $("dailyChestMenuButton")
){
  $("dailyChestMenuButton").onclick=
    claimDailyChest;
}

const v73BaseV56RenderDailyPreview=
  v56RenderDailyPreview;

v56RenderDailyPreview=function(
  announce=false
){

  v73BaseV56RenderDailyPreview(
    announce
  );

  const card=
    $("v56DailyCard");

  if(card){
    const reward=
      v73DailyChallengeReward();

    const info=
      document.createElement(
        "p"
      );

    info.innerHTML=
      `<b>완료 보상:</b> 프리즘 +${reward.prism} · 프로필 XP +${reward.profileXp}`+
      (
        save.dailyChallengeRewardDate===
        v73TodayKey()
          ?
          " · 오늘 수령 완료"
          :
          ""
      );

    card.append(
      info
    );
  }

  refreshDailyRewardUi();

};

const v73BaseV56UpdateSystems=
  v56UpdateSystems;

v56UpdateSystems=function(
  dt
){

  const result=
    v73BaseV56UpdateSystems(
      dt
    );

  if(
    gameMode==="daily" &&
    v56State?.daily &&
    v56State.dailyGoalCompleted &&
    save.dailyChallengeRewardDate!==
      v56State.daily.dateKey
  ){
    grantDailyChallengeReward();
  }

  return result;

};

/* ---------- v79 · 고난도 전투 강화 + 낮/밤 적 수 ---------- */

function getTimeEnemyCountMultiplier(){

  switch(
    timeOfDay
  ){
    case "dawn":
      return 1.00;

    case "morning":
      return .97;

    case "noon":
      return .94;

    case "evening":
      return 1.12;

    default:
      return 1.32;
  }

}

function getV79LateWaveRamp(){

  return 1+
    Math.min(
      .78,
      Math.max(
        0,
        wave-
        8
      )*
      .015
    );

}

const v73BaseStartWave=
  startWave;

startWave=function(){

  const result=
    v73BaseStartWave();

  if(
    state==="playing"
  ){
    /*
      숫자만 과도하게 늘리면 멀티 렉이 다시 커질 수 있어
      적 수는 강하게, 하지만 상한 내에서만 증가시킨다.
    */
    const countMultiplier=
      (
        1.18+
        Math.min(
          .20,
          wave*
          .0042
        )
      )*
      getTimeEnemyCountMultiplier();

    spawnRemaining=
      Math.min(
        Math.max(
          0,
          getActiveEnemyCap()-
          5
        ),
        Math.max(
          0,
          Math.round(
            spawnRemaining*
            countMultiplier
          )
        )
      );
  }

  return result;

};

const v73BaseSpawnEnemy=
  spawnEnemy;

spawnEnemy=function(){

  const before=
    enemies.length;

  const result=
    v73BaseSpawnEnemy();

  const lateWaveRamp=
    getV79LateWaveRamp();

  for(
    let index=before;
    index<
      enemies.length;
    index++
  ){
    const enemy=
      enemies[index];

    if(
      !enemy ||
      enemy.boss ||
      enemy.v73DifficultyApplied
    ){
      continue;
    }

    enemy.v73DifficultyApplied=
      true;

    enemy.maxHp *=
      1.22*
      lateWaveRamp;

    enemy.hp *=
      1.22*
      lateWaveRamp;

    enemy.speed *=
      1.08+
      Math.min(
        .12,
        wave*
        .0022
      );

    enemy.damage *=
      1.18*
      (
        1+
        Math.min(
          .55,
          wave*
          .008
        )
      );
  }

  return result;

};

const v73BaseSpawnBoss=
  spawnBoss;

spawnBoss=function(){

  const before=
    enemies.length;

  const result=
    v73BaseSpawnBoss();

  const lateWaveRamp=
    getV79LateWaveRamp();

  for(
    let index=before;
    index<
      enemies.length;
    index++
  ){
    const enemy=
      enemies[index];

    if(
      !enemy?.boss ||
      enemy.v73DifficultyApplied
    ){
      continue;
    }

    enemy.v73DifficultyApplied=
      true;

    enemy.maxHp *=
      1.38*
      lateWaveRamp;

    enemy.hp *=
      1.38*
      lateWaveRamp;

    enemy.speed *=
      1.09+
      Math.min(
        .10,
        wave*
        .0019
      );

    enemy.damage *=
      1.25*
      (
        1+
        Math.min(
          .65,
          wave*
          .009
        )
      );

    enemy.shootTimer *=
      .78;

    enemy.skillTimer *=
      .76;

    if(
      Number.isFinite(
        enemy.weakHp
      )
    ){
      enemy.weakHp *=
        1.70*
        lateWaveRamp;
    }
  }

  return result;

};

/* ---------- 낮/밤 배경 팔레트 ---------- */

function getEnvironmentPalette(){

  if(timeOfDay==="dawn"){
    return{
      tint:"#cc9d88",
      alpha:.22,
      blend:"screen"
    };
  }

  if(timeOfDay==="morning"){
    return{
      tint:"#8fc8e2",
      alpha:.42,
      blend:"screen"
    };
  }

  if(timeOfDay==="noon"){
    return{
      tint:"#b9def0",
      alpha:.55,
      blend:"screen"
    };
  }

  if(timeOfDay==="evening"){
    return{
      tint:"#ad655c",
      alpha:.24,
      blend:"screen"
    };
  }

  return{
    tint:"#071226",
    alpha:.68,
    blend:"multiply"
  };

}

const v73BaseDrawCity=
  drawCity;

drawCity=function(){

  v73BaseDrawCity();

  const palette=
    getEnvironmentPalette();

  ctx.save();
  ctx.globalCompositeOperation=
    palette.blend;

  ctx.globalAlpha=
    palette.alpha;

  ctx.fillStyle=
    palette.tint;

  ctx.fillRect(
    0,
    0,
    WIDTH,
    HEIGHT
  );

  ctx.restore();

  /*
    낮에는 도로와 건물 전체에 약한 하늘빛을 더해
    밤의 짙은 남청색과 즉시 구별되게 한다.
  */
  if(
    timeOfDay==="morning" ||
    timeOfDay==="noon"
  ){
    ctx.save();

    ctx.globalCompositeOperation=
      "screen";

    ctx.globalAlpha=
      timeOfDay==="noon"
        ?
        .13
        :
        .09;

    ctx.fillStyle=
      "#d9f3ff";

    ctx.fillRect(
      0,
      0,
      WIDTH,
      HEIGHT
    );

    ctx.restore();
  }

};

/* ---------- 자연스러운 안개 ---------- */

function drawNaturalFog(){

  const mode=
    GRAPHICS_MODES[
      graphicsMode
    ] ||
    GRAPHICS_MODES.normal;

  const t=
    performance.now()*
    .000055;

  const daytime=
    timeOfDay==="morning" ||
    timeOfDay==="noon";

  const fogRgb=
    daytime
      ?
      "190,210,218"
      :
      timeOfDay==="night"
        ?
        "100,119,139"
        :
        "156,171,181";

  const baseAlpha=
    daytime
      ?
      .13
      :
      timeOfDay==="night"
        ?
        .22
        :
        .17;

  ctx.save();

  const base=
    ctx.createLinearGradient(
      0,
      0,
      WIDTH,
      HEIGHT
    );

  base.addColorStop(
    0,
    `rgba(${fogRgb},${baseAlpha*.72})`
  );

  base.addColorStop(
    .45,
    `rgba(${fogRgb},${baseAlpha})`
  );

  base.addColorStop(
    1,
    `rgba(${fogRgb},${baseAlpha*.66})`
  );

  ctx.fillStyle=
    base;

  ctx.fillRect(
    0,
    0,
    WIDTH,
    HEIGHT
  );

  const layerCount=
    mode.detail>=7
      ?
      8
      :
      mode.detail>=4
        ?
        6
        :
        4;

  for(
    let i=0;
    i<
      layerCount;
    i++
  ){
    const phase=
      t*
      (
        .55+
        i*
        .08
      )+
      i*
      1.71;

    const x=
      WIDTH*
      (
        .1+
        (
          i%
          4
        )*
        .29
      )+
      Math.sin(
        phase*
        1.13
      )*
      WIDTH*
      .22;

    const y=
      HEIGHT*
      (
        .18+
        (
          i%
          3
        )*
        .32
      )+
      Math.cos(
        phase*
        .87
      )*
      HEIGHT*
      .18;

    const radius=
      Math.max(
        WIDTH,
        HEIGHT
      )*
      (
        .36+
        (
          i%
          3
        )*
        .11
      );

    const cloud=
      ctx.createRadialGradient(
        x,
        y,
        0,
        x,
        y,
        radius
      );

    const cloudAlpha=
      baseAlpha*
      (
        .62+
        (
          i%
          2
        )*
        .20
      );

    cloud.addColorStop(
      0,
      `rgba(${fogRgb},${cloudAlpha})`
    );

    cloud.addColorStop(
      .35,
      `rgba(${fogRgb},${cloudAlpha*.72})`
    );

    cloud.addColorStop(
      .72,
      `rgba(${fogRgb},${cloudAlpha*.26})`
    );

    cloud.addColorStop(
      1,
      `rgba(${fogRgb},0)`
    );

    ctx.fillStyle=
      cloud;

    ctx.fillRect(
      0,
      0,
      WIDTH,
      HEIGHT
    );
  }

  ctx.restore();

}

const v73BaseDrawAtmosphere=
  drawAtmosphere;

drawAtmosphere=function(){

  const actualWeather=
    weather;

  /*
    기존 중앙 원형 시야/경계선을 그리지 않도록
    기본 대기 렌더에는 fog를 잠시 clear로 전달한다.
  */
  if(
    actualWeather===
    "fog"
  ){
    weather=
      "clear";
  }

  try{
    v73BaseDrawAtmosphere();
  }finally{
    weather=
      actualWeather;
  }

  if(
    actualWeather===
    "fog"
  ){
    drawNaturalFog();
  }

};

/* ---------- 초고퀄리티 기본 ---------- */

const v73BaseApplyGraphicsMode=
  applyGraphicsMode;

applyGraphicsMode=function(
  mode
){

  const resolved=
    GRAPHICS_MODES[
      mode
    ]
      ?
      mode
      :
      "ultra";

  const result=
    v73BaseApplyGraphicsMode(
      resolved
    );

  const pauseSelect=
    $("pauseGraphicsSelect");

  if(pauseSelect){
    pauseSelect.value=
      graphicsMode;
  }

  return result;

};

/* ---------- 오디오 기본값 / 일시정지 설정 ---------- */

const v73BaseUpdateAudioVolumes=
  updateAudioVolumes;

updateAudioVolumes=function(){

  /*
    기존 Gain 구조는 유지하되 v73 기본값만 높인다.
  */
  if(
    save.bgmVolume===
    undefined
  ){
    save.bgmVolume=
      .52;
  }

  if(
    save.sfxVolume===
    undefined
  ){
    save.sfxVolume=
      .82;
  }

  if(
    save.gunVolume===
    undefined
  ){
    save.gunVolume=
      .28;
  }

  return v73BaseUpdateAudioVolumes();

};

syncAudioSettingsUI=function(){

  const soundValue=
    save.soundEnabled===
    false
      ?
      "off"
      :
      "on";

  const bgmValue=
    Math.round(
      clamp(
        Number(
          save.bgmVolume??
          .52
        ),
        0,
        1
      )*
      100
    );

  const sfxValue=
    Math.round(
      clamp(
        Number(
          save.sfxVolume??
          .82
        ),
        0,
        1
      )*
      100
    );

  const gunValue=
    Math.round(
      clamp(
        Number(
          save.gunVolume??
          .28
        ),
        0,
        1
      )*
      100
    );

  const pairs=[
    [
      ui.soundSelect,
      soundValue
    ],
    [
      $("pauseSoundSelect"),
      soundValue
    ],
    [
      ui.bgmVolume,
      String(bgmValue)
    ],
    [
      $("pauseBgmVolume"),
      String(bgmValue)
    ],
    [
      ui.sfxVolume,
      String(sfxValue)
    ],
    [
      $("pauseSfxVolume"),
      String(sfxValue)
    ],
    [
      ui.gunVolume,
      String(gunValue)
    ],
    [
      $("pauseGunVolume"),
      String(gunValue)
    ]
  ];

  for(
    const [
      element,
      value
    ] of pairs
  ){
    if(element){
      element.value=
        value;
    }
  }

  const labels=[
    [
      ui.bgmVolumeText,
      bgmValue
    ],
    [
      $("pauseBgmVolumeText"),
      bgmValue
    ],
    [
      ui.sfxVolumeText,
      sfxValue
    ],
    [
      $("pauseSfxVolumeText"),
      sfxValue
    ],
    [
      ui.gunVolumeText,
      gunValue
    ],
    [
      $("pauseGunVolumeText"),
      gunValue
    ]
  ];

  for(
    const [
      label,
      value
    ] of labels
  ){
    if(label){
      label.textContent=
        `${value}%`;
    }
  }

  if(
    $("pauseGraphicsSelect")
  ){
    $("pauseGraphicsSelect").value=
      graphicsMode;
  }

};

function v73SetSoundEnabled(
  enabled
){

  save.soundEnabled=
    Boolean(
      enabled
    );

  persist();

  if(
    save.soundEnabled
  ){
    unlockAudio();
  }

  updateAudioVolumes();
  syncAudioSettingsUI();

}

function v73SetVolume(
  key,
  value
){

  save[key]=
    clamp(
      Number(
        value
      )/
      100,
      0,
      1
    );

  persist();
  updateAudioVolumes();
  syncAudioSettingsUI();

}

if(
  $("pauseGraphicsSelect")
){
  $("pauseGraphicsSelect").onchange=
    () => {

      applyGraphicsMode(
        $("pauseGraphicsSelect").value
      );

    };
}

if(
  $("pauseSoundSelect")
){
  $("pauseSoundSelect").onchange=
    () => {

      v73SetSoundEnabled(
        $("pauseSoundSelect").value!==
        "off"
      );

    };
}

if(
  $("pauseBgmVolume")
){
  $("pauseBgmVolume").oninput=
    () =>
      v73SetVolume(
        "bgmVolume",
        $("pauseBgmVolume").value
      );
}

if(
  $("pauseSfxVolume")
){
  $("pauseSfxVolume").oninput=
    () =>
      v73SetVolume(
        "sfxVolume",
        $("pauseSfxVolume").value
      );
}

if(
  $("pauseGunVolume")
){
  $("pauseGunVolume").oninput=
    () =>
      v73SetVolume(
        "gunVolume",
        $("pauseGunVolume").value
      );
}

/* ---------- 다양한 BGM ---------- */

currentBgmTheme=function(){

  if(
    state===
    "menu"
  ){
    return "menu";
  }

  if(
    state===
    "waveComplete"
  ){
    return "shop";
  }

  if(
    currentBoss &&
    !currentBoss.dead
  ){
    return "boss";
  }

  if(
    timeOfDay===
    "dawn"
  ){
    return "dawn";
  }

  if(
    timeOfDay===
    "morning" ||
    timeOfDay===
    "noon"
  ){
    return "day";
  }

  if(
    timeOfDay===
    "evening"
  ){
    return "evening";
  }

  return "night";

};

startBgm=function(){

  if(
    audioSystem.bgmTimer ||
    !audioSystem.ctx
  ){
    return;
  }

  const themes={

    menu:[
      {root:110,notes:[0,7,12,14,12,7,5,7],beat:4,bass:55,pad:[0,7],noise:false},
      {root:98,notes:[0,5,9,12,9,5,7,12],beat:4,bass:49,pad:[0,9],noise:false}
    ],

    shop:[
      {root:123.47,notes:[0,4,7,11,7,4,2,7],beat:4,bass:61.7,pad:[0,4,7],noise:false},
      {root:130.81,notes:[0,7,9,12,9,7,4,7],beat:4,bass:65.4,pad:[0,7],noise:false}
    ],

    dawn:[
      {root:92.5,notes:[0,5,7,12,10,7,5,3],beat:4,bass:46.2,pad:[0,5],noise:false},
      {root:98,notes:[0,3,7,10,12,10,7,3],beat:4,bass:49,pad:[0,7],noise:false}
    ],

    day:[
      {root:87.31,notes:[0,4,7,12,9,7,4,2],beat:2,bass:43.65,pad:[0,7],noise:true},
      {root:82.41,notes:[0,3,7,10,7,3,5,10],beat:2,bass:41.2,pad:[0,7],noise:true}
    ],

    evening:[
      {root:77.78,notes:[0,3,7,12,10,7,5,3],beat:3,bass:38.89,pad:[0,7],noise:true},
      {root:73.42,notes:[0,5,8,12,8,5,3,5],beat:3,bass:36.7,pad:[0,5],noise:true}
    ],

    night:[
      {root:73.42,notes:[0,5,7,12,10,7,5,3],beat:4,bass:36.7,pad:[0,5],noise:false},
      {root:69.3,notes:[0,3,6,10,8,6,3,1],beat:4,bass:34.65,pad:[0,6],noise:false}
    ],

    boss:[
      {root:65.41,notes:[0,1,6,1,0,8,6,1],beat:2,bass:32.7,pad:[0,6],noise:true},
      {root:58.27,notes:[0,6,1,8,0,6,10,1],beat:2,bass:29.14,pad:[0,1,6],noise:true}
    ]

  };

  const tick=
    () => {

      if(
        !audioSystem.unlocked ||
        save.soundEnabled===
        false
      ){
        return;
      }

      const theme=
        currentBgmTheme();

      audioSystem.theme=
        theme;

      const absoluteStep=
        audioSystem.bgmStep++;

      const step=
        absoluteStep%
        32;

      const variants=
        themes[theme]||
        themes.day;

      const cfg=
        variants[
          Math.floor(
            absoluteStep/
            64
          )%
          variants.length
        ];

      if(
        step%
        cfg.beat===
        0
      ){
        const semitone=
          cfg.notes[
            (
              step/
              cfg.beat
            )%
            cfg.notes.length|
            0
          ];

        const freq=
          cfg.root*
          Math.pow(
            2,
            semitone/
            12
          );

        audioTone({
          frequency:freq,
          endFrequency:freq*.997,
          duration:theme==="boss"?.24:.39,
          volume:theme==="boss"?.040:.028,
          type:
            theme==="night"
              ?
              "sine"
              :
              "triangle",
          destination:"music",
          release:.32
        });
      }

      if(
        step%
        8===
        0
      ){
        audioTone({
          frequency:cfg.bass,
          endFrequency:cfg.bass*.92,
          duration:theme==="boss"?.38:.52,
          volume:theme==="boss"?.043:.025,
          type:"sine",
          destination:"music",
          release:.27
        });
      }

      if(
        step%
        16===
        0 &&
        audioSystem.activeVoices<
        audioSystem.maxVoices-
        4
      ){
        for(
          const interval
          of cfg.pad
        ){
          const freq=
            cfg.root*
            .5*
            Math.pow(
              2,
              interval/
              12
            );

          audioTone({
            frequency:freq,
            endFrequency:freq*1.002,
            duration:1.55,
            volume:theme==="boss"?.015:.011,
            type:"sine",
            destination:"music",
            attack:.14,
            release:.72,
            detune:
              interval===
              0
                ?
                -4
                :
                4
          });
        }
      }

      if(
        cfg.noise &&
        step%
        4===
        2
      ){
        audioNoise({
          duration:theme==="boss"?.065:.04,
          volume:theme==="boss"?.012:.006,
          destination:"music",
          highpass:theme==="boss"?1700:3900,
          lowpass:9000,
          playbackRate:1.42
        });
      }

      if(
        theme==="boss" &&
        step%
        8===
        6
      ){
        audioTone({
          frequency:52,
          endFrequency:32,
          duration:.18,
          volume:.036,
          type:"sawtooth",
          destination:"music",
          release:.09
        });
      }

      if(
        (
          weather==="rain" ||
          weather==="heavyRain"
        ) &&
        step%
        8===
        4
      ){
        audioNoise({
          duration:.18,
          volume:
            weather==="heavyRain"
              ?
              .0045
              :
              .0028,
          destination:"music",
          highpass:5000,
          lowpass:12000,
          playbackRate:1.25
        });
      }

    };

  audioSystem.bgmTimer=
    setInterval(
      tick,
      250
    );

};

/* ---------- 상태 전환 시 관리자 버튼 / 설정 동기화 ---------- */

const v73BaseStartRun=
  startRun;

startRun=function(
  mode
){

  const result=
    v73BaseStartRun(
      mode
    );

  updateAdminButton();

  return result;

};

const v73QuitHandler=
  $("quitButton")?.onclick;

if(
  $("quitButton") &&
  v73QuitHandler
){
  $("quitButton").onclick=
    (...args) => {

      const result=
        v73QuitHandler(
          ...args
        );

      updateAdminButton();
      refreshDailyRewardUi();

      return result;

    };
}

const v73RestartHandler=
  $("restartButton")?.onclick;

if(
  $("restartButton") &&
  v73RestartHandler
){
  $("restartButton").onclick=
    (...args) => {

      const result=
        v73RestartHandler(
          ...args
        );

      updateAdminButton();
      refreshDailyRewardUi();

      return result;

    };
}

const v73PauseHandler=
  $("pauseButton")?.onclick;

if(
  $("pauseButton") &&
  v73PauseHandler
){
  $("pauseButton").onclick=
    (...args) => {

      syncAudioSettingsUI();

      return v73PauseHandler(
        ...args
      );

    };
}


/* =========================================================
   v74 · 전투 로드아웃 완전 비영구화 + TOP 7 + 확장 무기
========================================================= */

const V74_TRANSIENT_SAVE_KEYS=[
  "unlockedEvolutions",
  "weaponMastery",
  "selectedPet",
  "selectedPets",
  "ownedPets",
  "petDataResetVersion"
];

function v74ResetTransientSaveState(){

  /*
    예전 버전에서 저장된 전투 장비 데이터가 남아 있어도
    v74부터는 게임 시작 상태에 영향을 주지 않는다.
  */
  save.unlockedEvolutions={};
  save.weaponMastery={};
  save.selectedPet="drone";
  save.selectedPets=["drone"];
  save.ownedPets=["drone"];
  save.petDataResetVersion=74;

}

const v74BasePersist=
  persist;

persist=function(
  options={}
){

  /*
    기존 코드가 legacy 필드를 실수로 수정하더라도
    localStorage에는 절대 기록되지 않도록 저장 순간에 제거한다.
  */
  const backup={};

  for(
    const key of V74_TRANSIENT_SAVE_KEYS
  ){
    backup[key]=
      save[key];

    delete save[key];
  }

  try{
    return v74BasePersist(
      options
    );
  }finally{
    for(
      const key of V74_TRANSIENT_SAVE_KEYS
    ){
      save[key]=
        backup[key];
    }
  }

};

const v74BaseCloudProfilePayload=
  cloudProfilePayload;

cloudProfilePayload=function(){

  const payload=
    v74BaseCloudProfilePayload();

  for(
    const key of V74_TRANSIENT_SAVE_KEYS
  ){
    delete payload[
      key
    ];
  }

  payload.version=
    GAME_VERSION;

  return payload;

};

const v74BaseApplyCloudProfile=
  applyCloudProfile;

applyCloudProfile=function(
  profile
){

  const clean=
    profile &&
    typeof profile===
      "object"
      ?
      JSON.parse(
        JSON.stringify(
          profile
        )
      )
      :
      profile;

  if(
    clean &&
    typeof clean===
      "object"
  ){
    for(
      const key of V74_TRANSIENT_SAVE_KEYS
    ){
      delete clean[
        key
      ];
    }
  }

  const result=
    v74BaseApplyCloudProfile(
      clean
    );

  v74ResetTransientSaveState();

  persist(
    {
      cloud:false
    }
  );

  return result;

};

/*
  메뉴의 펫 선택은 영구 장착 기능이 아니므로
  설명 전용으로 바꾼다.
*/
renderPetSelect=function(){

  if(
    !ui.petSelect
  ){
    return;
  }

  ui.petSelect.innerHTML="";

  const option=
    document.createElement(
      "option"
    );

  option.value="";
  option.textContent=
    "펫은 매 게임 정찰 드론부터 시작합니다";

  ui.petSelect.append(
    option
  );

  ui.petSelect.value="";
  ui.petSelect.disabled=
    true;

  if(
    ui.petLoadoutSummary
  ){
    ui.petLoadoutSummary.textContent=
      `매 판 초기화 · 기본 동시 장착 ${getPetSlotLimit()}칸 · 환생 1회마다 +1칸`;
  }

  if(
    ui.petLoadoutButtons
  ){
    ui.petLoadoutButtons.innerHTML="";

    const info=
      document.createElement(
        "p"
      );

    info.className=
      "pet-detail-note";

    info.textContent=
      "펫 구매와 장착은 게임 안의 상점에서 진행하며 현재 판에서만 유지됩니다. 다음 게임은 다시 정찰 드론 1마리부터 시작합니다.";

    ui.petLoadoutButtons.append(
      info
    );
  }

};

toggleSavedPetSelection=function(){

  showMessage(
    "펫은 게임마다 초기화됩니다.",
    "게임 안의 상점에서 현재 판에 사용할 펫을 구매하고 장착하세요."
  );

  return false;

};

resetAllPetProgress=function(
  options={}
){

  if(
    player
  ){
    player.ownedPets=[
      "drone"
    ];

    player.petIds=[
      "drone"
    ];

    player.petId=
      "drone";

    player.petStates={};

    notifyMultiplayerLoadoutChanged();

    if(
      typeof renderPets===
        "function"
    ){
      renderPets();
    }
  }

  if(
    options.showMessage!==
      false
  ){
    showMessage(
      "현재 판 펫 초기화 완료",
      "정찰 드론 1마리 상태로 돌아갔습니다. 다음 게임에도 펫 진행은 이어지지 않습니다."
    );
  }

};

/*
  매 게임 시작 직전에 legacy 전투 저장 상태를 비우고,
  시작 후에도 실제 player 로드아웃을 다시 기본값으로 확정한다.
*/
const v74BaseStartRun=
  startRun;

startRun=function(
  mode="normal"
){

  v74ResetTransientSaveState();

  const result=
    v74BaseStartRun(
      mode
    );

  if(
    player
  ){
    player.weaponSlots=[
      "pistol"
    ];

    player.activeSlot=0;

    player.weaponLevels={};

    player.weaponColors={
      pistol:"power"
    };

    player.unlockedEvolutions={};

    player.ownedPets=[
      "drone"
    ];

    player.petIds=[
      "drone"
    ];

    player.petId=
      "drone";

    player.petStates={};

    player.meleeWeapon=
      "wornSword";

    player.ownedMelee=[
      "wornSword"
    ];

    player._loadoutRevision=0;

    syncPrimaryPetFields(
      player
    );

    notifyMultiplayerLoadoutChanged();
  }

  return result;

};

/*
  게임 설명의 무기 표 위에 저장 규칙을 자세히 표시한다.
*/
const v74BaseRenderDetailedHelpCatalog=
  renderDetailedHelpCatalog;

renderDetailedHelpCatalog=function(){

  v74BaseRenderDetailedHelpCatalog();

  const weaponCatalog=
    $("weaponHelpCatalog");

  if(
    weaponCatalog
  ){
    const notice=
      document.createElement(
        "div"
      );

    notice.className=
      "catalog-card";

    notice.innerHTML=
      `<h4>전투 장비 저장 규칙 · 중요</h4>`+
      `<p>Last Wave의 무기와 전투 장비는 한 번의 플레이 안에서 조합을 완성하는 로그라이크 방식입니다. `+
      `게임에서 구매한 총기, 무기 강화 단계, 탄환 색상, 무기 진화, 합체 무기, 펫 구매·장착, 근접 무기 구매·장착은 현재 판에서만 유지됩니다.</p>`+
      `<p class="catalog-stat">다음 게임을 시작하면 권총 +0 · 기본 백색(공격력) 색상 · 정찰 드론 1마리 · 낡은 칼 상태로 다시 시작합니다. `+
      `영구 저장되는 것은 계정, 닉네임, 프로필 레벨, 환생, 재화, 직업 해금, 누적 기록, 일일 보상 수령 상태, 관리자 버튼 해금, 그래픽·오디오 설정입니다.</p>`;

    weaponCatalog.prepend(
      notice
    );
  }

};

v74ResetTransientSaveState();
persist(
  {
    cloud:false
  }
);




/* =========================================================
   v75 · 계정 없는 게스트 모드
========================================================= */
const GUEST_MODE_PREF_KEY="lastWaveGuestModeV75";
const GUEST_PROFILE_KEY="lastWaveGuestProfileV75";
const GUEST_NICKNAME_KEY="lastWaveGuestNicknameV75";
const GUEST_PLAYER_ID_KEY="lastWaveGuestPlayerIdV75";

let guestModeActive=localStorage.getItem(GUEST_MODE_PREF_KEY)==="1";
let guestSnapshotTimer=0;

function getGuestPlayerId(){
  let id=localStorage.getItem(GUEST_PLAYER_ID_KEY)||"";
  if(!isValidUuid(id)){
    id=createId();
    localStorage.setItem(GUEST_PLAYER_ID_KEY,id);
  }
  return id;
}

function readGuestProfileSnapshot(){
  try{
    const raw=localStorage.getItem(GUEST_PROFILE_KEY);
    if(!raw) return null;
    const parsed=JSON.parse(raw);
    return parsed&&typeof parsed==="object"?parsed:null;
  }catch(error){
    console.warn("게스트 저장 데이터 읽기 실패",error);
    return null;
  }
}

function writeGuestProfileSnapshotNow(){
  if(!guestModeActive) return;

  try{
    localStorage.setItem(
      GUEST_PROFILE_KEY,
      JSON.stringify({
        version:76,
        savedAt:Date.now(),
        playerId:getGuestPlayerId(),
        nickname:safeText(save.nickname||"",16),
        profile:cloudProfilePayload()
      })
    );

    if(save.nickname){
      localStorage.setItem(GUEST_NICKNAME_KEY,save.nickname);
    }
  }catch(error){
    console.warn("게스트 로컬 저장 실패",error);
  }
}

function scheduleGuestProfileSnapshot(delay=180){
  if(!guestModeActive) return;
  clearTimeout(guestSnapshotTimer);
  guestSnapshotTimer=setTimeout(()=>{
    guestSnapshotTimer=0;
    writeGuestProfileSnapshotNow();
  },Math.max(0,Number(delay)||0));
}

function stopAccountCloudForGuest(){
  clearInterval(cloudPullTimer);
  clearTimeout(cloudSyncTimer);
  releaseCloudLease();
  cloudSyncReady=false;
  cloudSyncBusy=false;
  cloudSyncPending=false;
  cloudSyncDirty=false;
  cloudLastPayloadSignature="";
  storeAccountToken("");
  currentAccountUser=null;
}

function resetToFreshGuestProfile(){
  const preservedSettings={
    localPlayerId:save.localPlayerId,
    graphicsMode:save.graphicsMode,
    graphicsDefaultVersion:save.graphicsDefaultVersion,
    soundEnabled:save.soundEnabled,
    bgmVolume:save.bgmVolume,
    sfxVolume:save.sfxVolume,
    gunVolume:save.gunVolume,
    audioDefaultsVersion:save.audioDefaultsVersion
  };

  const fresh=JSON.parse(JSON.stringify(defaultSave));

  for(const key of Object.keys(save)){
    delete save[key];
  }

  Object.assign(save,fresh,preservedSettings);

  save.localPlayerId=isValidUuid(save.localPlayerId)?save.localPlayerId:createId();
  save.playerId=getGuestPlayerId();
  save.nickname="";

  if(typeof v56EnsureSaveData==="function") v56EnsureSaveData();
  if(typeof v73NormalizeSaveData==="function") v73NormalizeSaveData();
  if(typeof v74ResetTransientSaveState==="function") v74ResetTransientSaveState();
}

function restoreGuestProfileSnapshot(){
  const snapshot=readGuestProfileSnapshot();

  if(snapshot?.profile&&typeof snapshot.profile==="object"){
    try{
      applyCloudProfile(snapshot.profile);
    }catch(error){
      console.warn("게스트 진행도 복원 실패",error);
      resetToFreshGuestProfile();
    }
  }else{
    /* 최초 게스트는 로그인 계정의 로컬 캐시를 복사하지 않고 독립된 새 프로필로 시작한다. */
    resetToFreshGuestProfile();
  }

  const nickname=safeText(
    snapshot?.nickname||
    localStorage.getItem(GUEST_NICKNAME_KEY)||
    "",
    16
  );

  save.playerId=getGuestPlayerId();
  save.nickname=nickname.length>=2?nickname:"";
  persist({cloud:false});
}

function activateGuestMode(options={}){
  if(guestModeActive&&!currentAccountUser?.id){
    restoreGuestProfileSnapshot();
    updateAccountIdentityUi();

    if(!options.silent){
      if(save.nickname){
        showMessage("게스트 모드","이 기기의 게스트 진행도를 사용합니다.");
      }else if(!options.skipNicknamePrompt){
        openGuestNicknameOverlay();
      }
    }

    return true;
  }

  stopAccountCloudForGuest();
  guestModeActive=true;
  localStorage.setItem(GUEST_MODE_PREF_KEY,"1");
  restoreGuestProfileSnapshot();
  updateAccountIdentityUi();
  updateAccountStatus("게스트 모드 · 진행도는 이 기기에만 저장됩니다.","ok");
  scheduleGuestProfileSnapshot(0);

  if(!options.silent){
    if(save.nickname){
      showMessage("게스트 모드 시작",`${save.nickname}(으)로 바로 플레이할 수 있습니다.`);
    }else if(!options.skipNicknamePrompt){
      openGuestNicknameOverlay();
    }
  }

  return true;
}

function deactivateGuestMode(options={}){
  if(guestModeActive) writeGuestProfileSnapshotNow();

  guestModeActive=false;
  localStorage.removeItem(GUEST_MODE_PREF_KEY);
  clearTimeout(guestSnapshotTimer);
  guestSnapshotTimer=0;

  save.playerId=save.localPlayerId;
  save.nickname="";
  persist({cloud:false});
  updateAccountIdentityUi();
  updateAccountStatus("게스트 모드 종료 · 계정으로 로그인하거나 다시 게스트 모드를 시작하세요.","offline");

  if(!options.silent) showMessage("게스트 모드 종료");
}


function guestNicknameValue(){
  return safeText(
    save.nickname ||
    localStorage.getItem(GUEST_NICKNAME_KEY) ||
    "",
    16
  );
}

function openGuestNicknameOverlay(){
  if(!guestModeActive || currentAccountUser?.id){
    return false;
  }

  const overlay=$("guestNicknameOverlay");
  const input=$("guestNicknameInput");
  const status=$("guestNicknameStatus");

  if(!overlay || !input){
    return false;
  }

  input.value=guestNicknameValue();

  if(status){
    status.textContent=input.value
      ? `현재 게스트 닉네임: ${input.value} · 변경할 수도 있습니다.`
      : "계정 없이 사용할 닉네임을 2~16자로 입력하세요.";
  }

  showOverlay(overlay);

  /*
    게스트 닉네임 입력창은 계정용 입력 포털과 분리되어 있다.
    모바일에서도 이 실제 input에 직접 포커스한다.
  */
  setTimeout(()=>{
    try{
      input.focus();
      const end=input.value.length;
      input.setSelectionRange(end,end);
    }catch{}
  },30);

  return true;
}

function closeGuestNicknameOverlay(options={}){
  const overlay=$("guestNicknameOverlay");

  if(overlay){
    hideOverlay(overlay);
  }

  if(
    options.cancelGuestWhenEmpty &&
    guestModeActive &&
    !currentAccountUser?.id &&
    !guestNicknameValue()
  ){
    deactivateGuestMode({silent:true});
  }
}

function saveGuestNicknameFromOverlay(){
  if(!guestModeActive || currentAccountUser?.id){
    const status=$("guestNicknameStatus");
    if(status){
      status.textContent="현재 게스트 모드가 아닙니다.";
    }
    return false;
  }

  const input=$("guestNicknameInput");
  const status=$("guestNicknameStatus");

  const nickname=safeText(
    input?.value || "",
    16
  );

  if(nickname.length<2){
    if(status){
      status.textContent="게스트 닉네임은 2~16자로 입력하세요.";
    }
    return false;
  }

  const previousNickname=save.nickname;

  save.nickname=nickname;
  save.playerId=getGuestPlayerId();

  localStorage.setItem(
    GUEST_NICKNAME_KEY,
    nickname
  );

  persist({cloud:false});
  writeGuestProfileSnapshotNow();
  updateAccountIdentityUi();

  if(ui.nicknameInput){
    ui.nicknameInput.value=nickname;
  }

  if(ui.nicknameHud){
    ui.nicknameHud.textContent=nickname;
  }

  closeGuestNicknameOverlay();

  showMessage(
    "게스트 닉네임 저장 완료",
    `${nickname}(으)로 계정 없이 플레이할 수 있습니다.`
  );

  if(
    previousNickname &&
    previousNickname!==nickname
  ){
    syncRankingNicknameChange(
      previousNickname,
      nickname
    ).catch(()=>{});
  }

  return true;
}

function prepareForAccountLogin(){
  if(!guestModeActive) return;
  writeGuestProfileSnapshotNow();
  guestModeActive=false;
  localStorage.removeItem(GUEST_MODE_PREF_KEY);
  clearTimeout(guestSnapshotTimer);
  guestSnapshotTimer=0;
}

const v75BasePersist=persist;
persist=function(options={}){
  const result=v75BasePersist(options);
  if(guestModeActive) scheduleGuestProfileSnapshot();
  return result;
};

const v75BaseSetAccountButtonsBusy=setAccountButtonsBusy;
setAccountButtonsBusy=function(busy){
  const result=v75BaseSetAccountButtonsBusy(busy);
  const button=$("guestModeButton");
  if(button) button.disabled=Boolean(busy);
  return result;
};

updateAccountIdentityUi=function(){
  const loggedIn=Boolean(currentAccountUser?.id);
  const guest=Boolean(guestModeActive&&!loggedIn);
  const lockedNickname=Boolean(currentAccountUser?.nickname);
  const guestButton=$("guestModeButton");
  const guestStatus=$("guestModeStatus");

  if(loggedIn){
    if(ui.accountUsernameInput&&document.activeElement!==ui.accountUsernameInput){
      ui.accountUsernameInput.value=currentAccountUser.username||"";
    }

    save.playerId=currentAccountUser.id;

    if(lockedNickname){
      save.nickname=currentAccountUser.nickname;
      ui.nicknameInput.value=currentAccountUser.nickname;
      ui.nicknameHud.textContent=currentAccountUser.nickname;
      ui.nicknameStatus.textContent=`닉네임 고정됨: ${currentAccountUser.nickname} · 변경할 수 없습니다.`;
    }else{
      save.nickname="";
      ui.nicknameInput.value="";
      ui.nicknameHud.textContent="SURVIVOR";
      ui.nicknameStatus.textContent="이 계정의 닉네임을 한 번 설정하세요. 설정 후에는 변경할 수 없습니다.";
    }

  }else if(guest){
    save.playerId=getGuestPlayerId();
    const guestNickname=safeText(
      save.nickname||localStorage.getItem(GUEST_NICKNAME_KEY)||"",
      16
    );
    save.nickname=guestNickname.length>=2?guestNickname:"";
    ui.nicknameInput.value=save.nickname;
    ui.nicknameHud.textContent=save.nickname||"GUEST";
    ui.nicknameStatus.textContent=save.nickname
      ? `게스트 닉네임: ${save.nickname} · 이 기기에만 저장됩니다. 언제든 변경할 수 있습니다.`
      : "게스트 닉네임을 2~16자로 입력하고 저장하세요. 계정 없이 랭킹과 멀티플레이를 사용할 수 있습니다.";

  }else{
    save.playerId=save.localPlayerId;
    save.nickname="";
    ui.nicknameInput.value="";
    ui.nicknameHud.textContent="SURVIVOR";
    ui.nicknameStatus.textContent="계정으로 로그인하거나 게스트 모드를 시작하면 닉네임을 설정할 수 있습니다.";
  }

  ui.nicknameInput.readOnly=(!loggedIn&&!guest)||lockedNickname||IS_MOBILE;
  $("nicknameSaveButton").disabled=(!loggedIn&&!guest)||lockedNickname;

  if(ui.accountPasswordInput) ui.accountPasswordInput.value="";

  if(guestButton){
    guestButton.textContent=guest?"게스트 모드 종료":"게스트로 플레이";
    guestButton.classList.toggle("active",guest);
  }

  if(guestStatus){
    guestStatus.classList.toggle("active",guest);
    guestStatus.textContent=loggedIn
      ? "계정 모드 · 서버 저장과 다른 기기 이어하기를 사용할 수 있습니다."
      : guest
        ? "게스트 모드 활성화 · 이 기기에만 저장 · 솔로 랭킹/멀티플레이 사용 가능"
        : "게스트 버튼을 누르면 계정 없이 닉네임을 설정하고 바로 시작할 수 있습니다.";
  }

  const syncButton=$("accountSyncButton");
  const signOutButton=$("accountSignOutButton");
  const deleteButton=$("accountDeleteButton");
  if(syncButton) syncButton.disabled=!loggedIn;
  if(signOutButton) signOutButton.disabled=!loggedIn;
  if(deleteButton) deleteButton.disabled=!loggedIn;

  persist({cloud:false});
};

const v75BaseApplyCustomAccountPayload=applyCustomAccountPayload;
applyCustomAccountPayload=function(data){
  prepareForAccountLogin();
  const result=v75BaseApplyCustomAccountPayload(data);
  updateAccountIdentityUi();
  return result;
};

saveNickname=async function(){
  if(guestModeActive&&!currentAccountUser?.id){
    const nickname=safeText(ui.nicknameInput.value,16);
    if(nickname.length<2){
      ui.nicknameStatus.textContent="게스트 닉네임은 2~16자로 입력하세요.";
      return false;
    }

    const previousNickname=save.nickname;
    save.nickname=nickname;
    save.playerId=getGuestPlayerId();
    localStorage.setItem(GUEST_NICKNAME_KEY,nickname);
    persist({cloud:false});
    writeGuestProfileSnapshotNow();
    updateAccountIdentityUi();
    ui.nicknameStatus.textContent=`게스트 닉네임 저장 완료: ${nickname} · 현재 기기에만 저장됩니다.`;

    if(previousNickname&&previousNickname!==nickname){
      syncRankingNicknameChange(previousNickname,nickname).catch(()=>{});
    }

    return true;
  }

  if(!currentAccountUser?.id||!currentAccountToken){
    ui.nicknameStatus.textContent="계정으로 로그인하거나, 게스트 버튼을 눌러 계정 없이 닉네임을 설정하세요.";
    return false;
  }
  if(currentAccountUser.nickname){
    ui.nicknameStatus.textContent=`닉네임은 ${currentAccountUser.nickname}(으)로 고정되어 변경할 수 없습니다.`;
    return false;
  }

  const nickname=safeText(ui.nicknameInput.value,16);
  if(nickname.length<2){
    ui.nicknameStatus.textContent="닉네임은 2~16자로 입력하세요.";
    return false;
  }

  ui.nicknameStatus.textContent="닉네임 중복 확인 중...";
  try{
    const data=await accountRequest("setNickname",{nickname});
    currentAccountUser.nickname=data.account.nickname;
    save.nickname=data.account.nickname;
    save.playerId=currentAccountUser.id;
    persist({cloud:false});
    updateAccountIdentityUi();
    ui.nicknameStatus.textContent=`닉네임 설정 완료: ${save.nickname} · 이제 변경할 수 없습니다.`;
    return true;
  }catch(error){
    if(error?.code==="NICKNAME_TAKEN"){
      ui.nicknameStatus.textContent="이미 사용 중인 닉네임입니다. 다른 닉네임으로 다시 설정하세요.";
      return false;
    }
    ui.nicknameStatus.textContent=`닉네임 설정 실패: ${friendlyAuthError(error,"닉네임 설정")}`;
    return false;
  }
};

const v75BaseOpenMobileTextPortal=openMobileTextPortal;
openMobileTextPortal=function(target){
  if(target?.id==="nicknameInput"){
    if(!currentAccountUser&&!guestModeActive){
      ui.nicknameStatus.textContent="계정으로 로그인하거나, 게스트 버튼을 눌러 계정 없이 닉네임을 설정하세요.";
      return;
    }
    if(currentAccountUser?.nickname){
      ui.nicknameStatus.textContent="이 계정의 닉네임은 이미 고정되어 변경할 수 없습니다.";
      return;
    }
  }
  return v75BaseOpenMobileTextPortal(target);
};

initializeAccountSync=async function(){
  syncAutoLoginToggleUi();
  currentAccountToken=readStoredAccountToken();

  if(!currentAccountToken&&!guestModeActive&&window.Hub&&Hub.user()&&navigator.onLine){
    try{await hubConnect();updateAccountStatus(`통합 계정으로 로그인 · ${accountDisplayName()}`,"ok");return;}
    catch(error){console.warn("통합 계정 연결 실패",error);}
  }

  if(!currentAccountToken){
    currentAccountUser=null;
    cloudSyncReady=false;

    if(guestModeActive){
      activateGuestMode({silent:true});
      updateAccountStatus("게스트 모드 자동 복원 · 이 기기의 진행도를 사용합니다.","ok");
    }else{
      save.playerId=save.localPlayerId;
      save.nickname="";
      persist({cloud:false});
      updateAccountIdentityUi();
      updateAccountStatus("로그인하지 않음 · 계정 로그인 또는 게스트 모드를 선택하세요.","offline");
    }
    return;
  }

  updateAccountStatus("저장된 로그인 확인 중...","syncing");
  try{
    const data=await accountRequest("me");
    applyCustomAccountPayload(data);
    updateAccountStatus(`자동 로그인 완료 · ${accountDisplayName()}`,"ok");
  }catch(error){
    clearCustomAccountSession(`자동 로그인 실패: ${friendlyAuthError(error,"자동 로그인")} · 다시 로그인하세요.`);
  }
};

const guestModeButton=$("guestModeButton");
if(guestModeButton){
  guestModeButton.addEventListener("click",async()=>{
    if(accountActionBusy) return;

    try{
      if(guestModeActive&&!currentAccountUser){
        if(!save.nickname){
          openGuestNicknameOverlay();
          return;
        }

        deactivateGuestMode();
        return;
      }

      if(currentAccountUser||currentAccountToken){
        if(cloudSyncReady&&currentAccountUser&&currentAccountToken){
          try{await syncCloudProfile({force:true});}catch(error){console.warn("게스트 전환 전 계정 동기화 지연",error);}
        }
        if(currentAccountToken){
          try{await accountRequest("logout");}catch(error){console.warn("게스트 전환 전 원격 로그아웃 지연",error);}
        }
      }

      activateGuestMode();
    }catch(error){
      updateAccountStatus(`게스트 모드 전환 실패: ${friendlyAuthError(error,"게스트 모드")}`,"error");
    }
  });
}


const guestNicknameSaveButton=$("guestNicknameSaveButton");
const guestNicknameCancelButton=$("guestNicknameCancelButton");
const guestNicknameInput=$("guestNicknameInput");

if(guestNicknameSaveButton){
  guestNicknameSaveButton.addEventListener(
    "click",
    saveGuestNicknameFromOverlay
  );
}

if(guestNicknameCancelButton){
  guestNicknameCancelButton.addEventListener(
    "click",
    ()=>{
      closeGuestNicknameOverlay({
        cancelGuestWhenEmpty:true
      });
    }
  );
}

if(guestNicknameInput){
  guestNicknameInput.addEventListener(
    "input",
    ()=>{
      const status=$("guestNicknameStatus");

      if(status){
        status.textContent="";
      }
    }
  );

  guestNicknameInput.addEventListener(
    "keydown",
    event=>{
      if(event.isComposing){
        return;
      }

      if(event.key==="Enter"){
        event.preventDefault();
        saveGuestNicknameFromOverlay();
      }
    }
  );
}

addEventListener("pagehide",()=>{
  if(guestModeActive) writeGuestProfileSnapshotNow();
});


syncAudioSettingsUI();
refreshDailyRewardUi();
updateAdminButton();
v56RenderDailyPreview();


applyGraphicsMode(
  save.graphicsMode ||
  "ultra"
);

v74ResetTransientSaveState();
renderPetSelect();
renderDetailedHelpCatalog();
refreshProfileSummary();

syncAudioSettingsUI();

renderJobs();

updateAutoUI();

updateAdminButton();

initializeAccountSync().catch(error=>{
  updateAccountStatus(`계정 초기화 오류: ${error.message}`,"error");
});

syncGameplayTextSelection();

/* =========================================================
   게임 루프

   오류가 발생해도 다음 프레임은 계속 실행.
========================================================= */

let lastTime=
  performance.now();

let errorCooldown=
  0;

function frame(
  now
){


  syncGameplayTextSelection();
  const frameMode=GRAPHICS_MODES[graphicsMode] || GRAPHICS_MODES.normal;
  const targetFps=IS_MOBILE ? frameMode.targetFpsMobile : frameMode.targetFpsDesktop;
  const minFrameMs=1000/Math.max(20,targetFps||60);

  if(now-lastTime<minFrameMs*.88){
    requestAnimationFrame(frame);
    return;
  }

  let dt=
    (
      now-
      lastTime
    )/
    1000;

  lastTime=
    now;

  dt=
    Math.min(
      Math.max(
        dt,
        0
      ),
      .04
    );

  if(
    errorCooldown>
    0
  ){

    errorCooldown -=
      dt;

  }

  if(
    camera.shake>
    .1
  ){

    camera.shake *=
      .87;

    camera.sx=
      random(
        -camera.shake,
        camera.shake
      );

    camera.sy=
      random(
        -camera.shake,
        camera.shake
      );

  }else{

    camera.shake=
      0;

    camera.sx=
      0;

    camera.sy=
      0;

  }

  const v82CameraTarget=(typeof v82GetCameraTarget==="function")?v82GetCameraTarget():player;
  if(v82CameraTarget){
    camera.x=lerp(camera.x,v82CameraTarget.x,.11);
    camera.y=lerp(camera.y,v82CameraTarget.y,.11);
  }

  try{

    update(
      dt
    );

    draw();

  }catch(
    error
  ){

    if(
      !lastRuntimeError ||
      lastRuntimeError.message !== (error?.stack || error?.message || String(error))
    ){
      reportRuntimeError(
        error,
        `게임 루프 · state=${state} · wave=${wave}`
      );
    }

    if(
      errorCooldown<=
      0
    ){

      errorCooldown=
        3;

      showMessage(
        "오류 감지",
        error.message ||
        "게임 루프 오류"
      );

    }

  }

  requestAnimationFrame(
    frame
  );

}

requestAnimationFrame(
  frame
);



/* =========================================================
   v75 · 모든 팝업 상단 드래그 이동
========================================================= */
const popupDragState=new WeakMap();

function findPopupPanel(container){
  if(!container) return null;
  if(container.classList?.contains("overlay")){
    return Array.from(container.children).find(child=>child.classList?.contains("panel"))||null;
  }
  return container.querySelector?.(".mobile-account-card,.mobile-text-portal-card")||null;
}

function setPopupPanelOffset(panel,x,y){
  if(!panel) return;
  const safeX=Number.isFinite(x)?x:0;
  const safeY=Number.isFinite(y)?y:0;
  panel.dataset.dragX=String(safeX);
  panel.dataset.dragY=String(safeY);
  panel.style.transform=`translate3d(${safeX}px,${safeY}px,0)`;
}

function resetPopupPosition(container){
  const panel=findPopupPanel(container);
  if(panel) setPopupPanelOffset(panel,0,0);
}

function attachDraggablePopup(container){
  if(!container||container.id==="menu"||container.dataset.dragReady==="1") return;

  const panel=findPopupPanel(container);
  if(!panel) return;

  container.dataset.dragReady="1";
  panel.classList.add("popup-draggable-panel");

  const handle=document.createElement("div");
  handle.className="popup-drag-handle";
  handle.setAttribute("role","button");
  handle.setAttribute("tabindex","0");
  handle.setAttribute("aria-label","팝업 창 이동 · 두 번 누르면 위치 초기화");

  const grip=document.createElement("span");
  grip.className="popup-drag-grip";
  handle.appendChild(grip);
  panel.prepend(handle);

  setPopupPanelOffset(panel,Number(panel.dataset.dragX)||0,Number(panel.dataset.dragY)||0);

  let drag=null;

  function finishDrag(event){
    if(!drag) return;
    if(event&&event.pointerId!==undefined&&event.pointerId!==drag.pointerId) return;
    try{
      if(handle.hasPointerCapture?.(drag.pointerId)) handle.releasePointerCapture(drag.pointerId);
    }catch{}
    drag=null;
  }

  handle.addEventListener("pointerdown",event=>{
    if(!document.body.classList.contains("lw111-layout-edit")) return;
    if(event.button!==undefined&&event.button!==0) return;

    const rect=panel.getBoundingClientRect();
    drag={
      pointerId:event.pointerId,
      pointerX:event.clientX,
      pointerY:event.clientY,
      startX:Number(panel.dataset.dragX)||0,
      startY:Number(panel.dataset.dragY)||0,
      startRect:rect
    };

    try{handle.setPointerCapture(event.pointerId);}catch{}
    event.preventDefault();
  });

  handle.addEventListener("pointermove",event=>{
    if(!drag||event.pointerId!==drag.pointerId) return;

    const rawX=event.clientX-drag.pointerX;
    const rawY=event.clientY-drag.pointerY;
    const visibleX=72;
    const visibleY=42;

    const minDeltaX=-drag.startRect.right+visibleX;
    const maxDeltaX=innerWidth-visibleX-drag.startRect.left;
    const minDeltaY=-drag.startRect.bottom+visibleY;
    const maxDeltaY=innerHeight-visibleY-drag.startRect.top;

    const deltaX=clamp(rawX,Math.min(minDeltaX,maxDeltaX),Math.max(minDeltaX,maxDeltaX));
    const deltaY=clamp(rawY,Math.min(minDeltaY,maxDeltaY),Math.max(minDeltaY,maxDeltaY));

    setPopupPanelOffset(panel,drag.startX+deltaX,drag.startY+deltaY);
    event.preventDefault();
  });

  handle.addEventListener("pointerup",finishDrag);
  handle.addEventListener("pointercancel",finishDrag);
  handle.addEventListener("lostpointercapture",finishDrag);
  handle.addEventListener("dblclick",()=>resetPopupPosition(container));
  handle.addEventListener("keydown",event=>{
    if(event.key==="Home"||event.key==="Enter"){
      resetPopupPosition(container);
      event.preventDefault();
    }
  });

  popupDragState.set(container,{panel,handle});
}

function initializeDraggablePopups(){
  for(const overlay of document.querySelectorAll(".overlay")) attachDraggablePopup(overlay);
  attachDraggablePopup(document.getElementById("mobileAccountPortal"));
  attachDraggablePopup(document.getElementById("mobileTextPortal"));
}

initializeDraggablePopups();

addEventListener("resize",()=>{
  /* WeakMap은 순회할 수 없으므로 DOM에서 현재 패널을 확인한다. */
  for(const panel of document.querySelectorAll(".popup-draggable-panel")){
    const rect=panel.getBoundingClientRect();
    if(rect.right<40||rect.left>innerWidth-40||rect.bottom<40||rect.top>innerHeight-40){
      setPopupPanelOffset(panel,0,0);
    }
  }
});


/* =========================================================
   v77 · HUD / 이벤트 문구 / 주요 전투 버튼 이동
   메인 화면(#menu)은 제외한다.
========================================================= */

const movableGameUiState=new WeakMap();

function setMovableGameUiOffset(
  element,
  x,
  y
){
  if(!element){
    return;
  }

  const safeX=
    Number.isFinite(x)
      ?
      x
      :
      0;

  const safeY=
    Number.isFinite(y)
      ?
      y
      :
      0;

  element.dataset.uiDragX=
    String(
      safeX
    );

  element.dataset.uiDragY=
    String(
      safeY
    );

  /*
    기존 transform을 덮어쓰지 않기 위해 CSS translate 속성을 사용한다.
    missionHud/message처럼 원래 transform이 있는 UI도 안전하게 이동한다.
  */
  element.style.translate=
    `${safeX}px ${safeY}px`;
}

function resetMovableGameUi(
  element
){
  setMovableGameUiOffset(
    element,
    0,
    0
  );
}

function attachMovableGameUi(
  element
){
  if(
    !element ||
    element.closest?.(
      "#menu"
    ) ||
    element.dataset.uiDragReady===
      "1"
  ){
    return;
  }

  element.dataset.uiDragReady=
    "1";

  element.classList.add(
    "game-ui-movable"
  );

  setMovableGameUiOffset(
    element,
    Number(
      element.dataset.uiDragX
    ) ||
    0,
    Number(
      element.dataset.uiDragY
    ) ||
    0
  );

  let drag=
    null;

  let suppressClickUntil=
    0;

  function finish(
    event
  ){
    if(
      !drag
    ){
      return;
    }

    if(
      event?.pointerId!==undefined &&
      event.pointerId!==
        drag.pointerId
    ){
      return;
    }

    try{
      if(
        element.hasPointerCapture?.(
          drag.pointerId
        )
      ){
        element.releasePointerCapture(
          drag.pointerId
        );
      }
    }catch{}

    if(
      drag.moved
    ){
      suppressClickUntil=
        performance.now()+
        260;
    }

    element.dataset.uiDragging=
      "0";

    drag=
      null;
  }

  element.addEventListener(
    "pointerdown",
    event => {

      if(!document.body.classList.contains("lw111-layout-edit")){
        return;
      }

      if(
        event.button!==undefined &&
        event.button!==0
      ){
        return;
      }

      const rect=
        element.getBoundingClientRect();

      if(
        rect.width<=0 ||
        rect.height<=0
      ){
        return;
      }

      /*
        요청대로 UI의 윗부분을 잡았을 때만 이동한다.
        작은 버튼은 위쪽 45%, 일반 HUD는 최대 28px을 손잡이로 사용한다.
      */
      const relativeY=
        event.clientY-
        rect.top;

      const handleHeight=
        element.matches(
          "button"
        )
          ?
          Math.max(
            12,
            rect.height*
            .45
          )
          :
          Math.min(
            28,
            Math.max(
              14,
              rect.height*
              .32
            )
          );

      if(
        relativeY>
        handleHeight
      ){
        return;
      }

      drag={
        pointerId:
          event.pointerId,

        startPointerX:
          event.clientX,

        startPointerY:
          event.clientY,

        startX:
          Number(
            element.dataset.uiDragX
          ) ||
          0,

        startY:
          Number(
            element.dataset.uiDragY
          ) ||
          0,

        startRect:
          rect,

        moved:
          false
      };

      element.dataset.uiDragging=
        "1";

      try{
        element.setPointerCapture(
          event.pointerId
        );
      }catch{}

      event.preventDefault();

    },
    {
      passive:false
    }
  );

  element.addEventListener(
    "pointermove",
    event => {

      if(
        !drag ||
        event.pointerId!==
          drag.pointerId
      ){
        return;
      }

      const rawX=
        event.clientX-
        drag.startPointerX;

      const rawY=
        event.clientY-
        drag.startPointerY;

      if(
        !drag.moved &&
        Math.hypot(
          rawX,
          rawY
        )>
          5
      ){
        drag.moved=
          true;
      }

      if(
        !drag.moved
      ){
        return;
      }

      const visibleX=
        Math.min(
          72,
          Math.max(
            30,
            drag.startRect.width*
            .35
          )
        );

      const visibleY=
        Math.min(
          48,
          Math.max(
            22,
            drag.startRect.height*
            .45
          )
        );

      const minDeltaX=
        -drag.startRect.right+
        visibleX;

      const maxDeltaX=
        innerWidth-
        visibleX-
        drag.startRect.left;

      const minDeltaY=
        -drag.startRect.bottom+
        visibleY;

      const maxDeltaY=
        innerHeight-
        visibleY-
        drag.startRect.top;

      const deltaX=
        clamp(
          rawX,
          Math.min(
            minDeltaX,
            maxDeltaX
          ),
          Math.max(
            minDeltaX,
            maxDeltaX
          )
        );

      const deltaY=
        clamp(
          rawY,
          Math.min(
            minDeltaY,
            maxDeltaY
          ),
          Math.max(
            minDeltaY,
            maxDeltaY
          )
        );

      setMovableGameUiOffset(
        element,
        drag.startX+
          deltaX,
        drag.startY+
          deltaY
      );

      event.preventDefault();

    },
    {
      passive:false
    }
  );

  element.addEventListener(
    "pointerup",
    finish
  );

  element.addEventListener(
    "pointercancel",
    finish
  );

  element.addEventListener(
    "lostpointercapture",
    finish
  );

  /*
    버튼을 실제로 드래그했을 때 손을 떼면서 클릭되는 것을 막는다.
    이동하지 않은 일반 클릭은 그대로 작동한다.
  */
  element.addEventListener(
    "click",
    event => {

      if(
        performance.now()<
        suppressClickUntil
      ){
        event.preventDefault();
        event.stopImmediatePropagation();
      }

    },
    true
  );

  element.addEventListener(
    "dblclick",
    event => {

      if(!document.body.classList.contains("lw111-layout-edit")){
        return;
      }

      resetMovableGameUi(
        element
      );

      event.preventDefault();

    }
  );

  movableGameUiState.set(
    element,
    {
      reset:
        () =>
          resetMovableGameUi(
            element
          )
    }
  );
}

function initializeMovableGameUi(){

  const selectors=[
    "#stats",
    "#weaponHud",
    "#missionHud",
    "#bossHud",
    "#dangerHud",
    "#networkHud",
    "#timeHud",
    "#effects",
    "#message",
    "#v56EventHud",
    "#pauseButton",
    "#adminFloatingButton",
    "#ultimateButton",
    "#dashButton",
    "#meleeButton"
  ];

  for(
    const selector of
    selectors
  ){
    const element=
      document.querySelector(
        selector
      );

    if(
      element
    ){
      attachMovableGameUi(
        element
      );
    }
  }

}

initializeMovableGameUi();

/*
  적 도감/이벤트 HUD처럼 런타임에 나중에 만들어지는 UI도
  생성 즉시 드래그 기능을 붙인다.
*/
/*
  v78:
  v77의 subtree 전체 MutationObserver는 HUD textContent 변경에도
  계속 실행되어 매 프레임 전체 overlay/UI를 다시 검색할 수 있었다.
  이제 document.body의 직접 자식 추가만 가볍게 감시한다.
*/
const movableUiObserver=
  new MutationObserver(
    records => {

      for(
        const record
        of records
      ){
        for(
          const node
          of record.addedNodes
        ){
          if(
            node.nodeType!==
            Node.ELEMENT_NODE
          ){
            continue;
          }

          const element=
            node;

          if(
            element.matches?.(
              ".overlay"
            )
          ){
            attachDraggablePopup(
              element
            );
          }

          if(
            element.matches?.(
              "#v56EventHud"
            )
          ){
            attachMovableGameUi(
              element
            );
          }
        }
      }

    }
  );

movableUiObserver.observe(
  document.body,
  {
    childList:true,
    subtree:false
  }
);

addEventListener(
  "resize",
  () => {

    for(
      const element of
      document.querySelectorAll(
        ".game-ui-movable"
      )
    ){
      const rect=
        element.getBoundingClientRect();

      if(
        rect.right<
          26 ||
        rect.left>
          innerWidth-
          26 ||
        rect.bottom<
          22 ||
        rect.top>
          innerHeight-
          22
      ){
        resetMovableGameUi(
          element
        );
      }
    }

  }
);


