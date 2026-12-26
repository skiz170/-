import { useEffect, useRef } from 'react';
import { initGame } from './game/engine';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const cleanup = initGame(el);
    return () => {
      cleanup();
    };
  }, []);

  return (
    <>
      <div id="gameMount" ref={mountRef} />

      <div id="loading">
        <div style={{ fontSize: 38 }}>⚔️</div>
        <div>جاري تحميل ملحمة المعبد العائم...</div>
      </div>

      <div id="vig" />
      <div id="ctrlHint" />
      <div id="mmWrap" className="hidden">
        <canvas id="minimap" width={150} height={150} />
      </div>

      <div id="hud" className="hidden">
        <div id="hudL">
          <div className="lvlrow">
            <div id="lvlBadge" className="num">1</div>
            <div className="xpwrap">
              <div className="xptrack"><div id="xpfill" /></div>
              <small id="xptxt" className="num" />
            </div>
          </div>
          <div id="goldrow">🪙 <b id="gold" className="num">0</b></div>
          <div id="matrow" className="num" />
          <div id="qtrack" />
        </div>

        <div id="hudC">
          <div id="dname" className="dng" />
          <div id="pips" className="dng" />
          <div id="rtype" className="dng" />
          <div id="bossbar" className="hidden">
            <div id="bossname" />
            <div className="btrack"><div id="bossfill" /></div>
          </div>
          <div id="timer" className="hidden num" />
        </div>

        <div id="hudR" className="dng">
          <div className="bar2"><i id="hpfill" style={{ width: '100%' }} /><span id="hptext" className="num" /></div>
          <div className="bar2" style={{ height: 12 }}><i id="stfill" style={{ width: '100%' }} /></div>
          <div id="buffs" />
        </div>

        <div id="quickBtns">
          <button type="button" className="qbtn" id="qBtnInv" title="الجرد (I)">🎒</button>
          <button type="button" className="qbtn" id="qBtnQuests" title="المهام (J)">📜</button>
          <button type="button" className="qbtn" id="qBtnMute" title="كتم / تشغيل الصوت (M)">🔊</button>
          <button type="button" className="qbtn" id="qBtnPause" title="إيقاف مؤقت / إعدادات (Esc)">⚙️</button>
        </div>

        <div id="feed" />
        <div id="weaponbox" className="dng" />
        <div id="hint" />
        <button type="button" id="prompt" className="hidden" />
        <div id="cross" className="dng" />
        <div id="banner" />
        <div id="combo" />
      </div>

      {/* Touch Controls for mobile / tablet */}
      <div id="touchPad">
        <div id="joyBase"><div id="joyKnob" /></div>
        <div id="touchBtns">
          <button type="button" className="tbtn" id="tBtnSpec" title="قدرة">✨</button>
          <button type="button" className="tbtn" id="tBtnPot" title="علاج">🧪</button>
          <button type="button" className="tbtn" id="tBtnUse" title="تفاعل">E</button>
          <button type="button" className="tbtn" id="tBtnRoll" title="تدحرج">💨</button>
          <button type="button" className="tbtn atk" id="tBtnAtk" title="ضرب">⚔️</button>
          <button type="button" className="tbtn" id="tBtnLock" title="قفل هدف">🎯</button>
        </div>
      </div>

      <div id="flash" />
      <div id="toast" />
      <div id="fade" />
      <div id="cine" className="hidden">
        <div className="bar top" />
        <div className="bar bot" />
        <div id="cineText">
          <small id="cineSub" />
          <h1 id="cineName" />
          <div id="cineTitle" />
        </div>
      </div>

      {/* Main Title Screen */}
      <div className="screen" id="mainScreen">
        <div className="title-shell">
          <div className="title-emblem" aria-hidden="true">
            <span style={{ fontSize: 28 }}>⚔️</span>
          </div>
          <h1>ملحمة المعبد العائم</h1>
          <p className="title-sub">
            ثلاث دنجنات، زعماء أسطوريون بمراحل متعددة، بلدة عائمة حيّة، وحوش وفرسان جدد، رفيق روحي مقاتل، وستة أنواع أسلحة بقدرات خاصة وندرة خرافية.
          </p>
          <div className="title-meta" id="titleMeta" />
          <div className="title-actions">
            <button type="button" className="btn green" id="btnPlay">دخول الردهة</button>
            <div className="title-actions-row">
              <button type="button" className="btn dark" id="btnCustom">تخصيص البطل</button>
              <button type="button" className="btn dark" id="btnSettings">الإعدادات</button>
            </div>
            <button type="button" className="btn dark sm" id="btnWipe" style={{ opacity: 0.85 }}>مسح التقدم المحفوظ</button>
          </div>
        </div>
      </div>

      {/* Character Customization */}
      <div className="screen hidden" id="customScreen">
        <div className="panel">
          <h2>تخصيص الشخصية</h2>
          <p className="muted" style={{ marginBottom: 10 }}>اسحب بالماوس على الشاشة لتدوير البطل ومشاهدته من كل الزوايا.</p>
          <div className="row"><label>التاج / القرون</label><div className="opts" id="optHair" /></div>
          <div className="row"><label>لون الزينة</label><div className="opts" id="optHairColor" /></div>
          <div className="row"><label>لون القناع</label><div className="opts" id="optSkin" /></div>
          <div className="row"><label>درع الحارس</label><div className="opts" id="optCloth" /></div>
          <div className="row"><label>لون الطاقة</label><div className="opts" id="optCape" /></div>
          <div className="row"><label>الطول</label><input type="range" id="optHeight" min={85} max={120} defaultValue={100} /></div>
          <div className="menu"><button type="button" className="btn green" id="btnCustomDone">حفظ ورجوع</button></div>
        </div>
      </div>

      {/* Settings / Pause */}
      <div className="screen hidden" id="settingsScreen">
        <div className="panel">
          <h2 id="setTitle">الإعدادات</h2>
          <div className="row"><label>الموسيقى</label><input type="range" id="setMusic" min={0} max={100} defaultValue={40} /></div>
          <div className="row"><label>المؤثرات الصوتية</label><input type="range" id="setSfx" min={0} max={100} defaultValue={70} /></div>
          <div className="row"><label>حساسية الكاميرا</label><input type="range" id="setSens" min={1} max={15} defaultValue={5} /></div>
          <div className="row"><label>عكس المحور الرأسي</label><div className="opts" id="optInv" /></div>
          <div className="row"><label>مساعدة التصويب</label><div className="opts" id="optAssist" /></div>
          <div className="row"><label>جودة الرسوم</label><div className="opts" id="optQuality" /></div>
          <h3 style={{ marginTop: 16 }}>تخصيص أزرار التحكم (اضغط الزر ثم المفتاح الجديد)</h3>
          <div id="keyRows" />
          <div className="menu">
            <button type="button" className="btn green" id="btnSettingsDone">متابعة</button>
            <button type="button" className="btn dark hidden" id="btnToLobby">الانسحاب والعودة للردهة (تحتفظ بالغنائم)</button>
            <button type="button" className="btn dark hidden" id="btnToTitle">القائمة الرئيسية</button>
          </div>
        </div>
      </div>

      {/* General Modal Panel (Inventory, Blacksmith, Shop, Cards, Quests, Stats, Portals) */}
      <div className="screen hidden" id="uiScreen">
        <div className="panel wide" id="uiPanel" />
      </div>
    </>
  );
}
