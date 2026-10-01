/* Local demo data only. Uses the application's normal auth/profile/upload APIs.
 * PLAYWRIGHT_MODULE may point to an external playwright-core installation. */
const {chromium, request} = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const fs = require('node:fs');
const path = require('node:path');
const base = process.env.DEMO_BASE_URL || 'http://localhost:8080';
if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw new Error('Only a local demo server is supported.');
if (process.env.CREATE_DEMO_ACCOUNTS !== '1') throw new Error('Set CREATE_DEMO_ACCOUNTS=1 to create ten demo accounts.');
const password = process.env.DEMO_PASSWORD || 'DemoMatch2026!';
const folder = path.resolve(process.env.DEMO_SEED_DIR || 'uploads/demo-seed');
fs.mkdirSync(folder, {recursive:true});
const manifestPath = path.join(folder, 'accounts.json');
const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : {base, accounts:[]};
if (manifest.base !== base) throw new Error('Existing demo manifest belongs to another server.');
const profiles = [
    ['nam01','Nguyễn Minh Khang','MALE','2002-04-12',178,70,'Huế','Thích chạy bộ buổi sáng, cà phê và những chuyến đi ngắn.'],
    ['nam02','Trần Gia Huy','MALE','2000-09-23',175,68,'Quảng Nam','Mê nhiếp ảnh, nghe nhạc indie và khám phá món ăn mới.'],
    ['nam03','Lê Hoàng Nam','MALE','2003-01-17',181,76,'Hà Nội','Thích bóng rổ, công nghệ và phim khoa học viễn tưởng.'],
    ['nam04','Phạm Đức Anh','MALE','1999-11-08',172,65,'Đà Nẵng','Hay đọc sách, nấu ăn và đi dạo bên bờ biển.'],
    ['nam05','Võ Nhật Minh','MALE','2001-06-30',177,72,'Bình Định','Yêu âm nhạc, chơi guitar và du lịch bằng tàu hỏa.'],
    ['nu01','Nguyễn Ngọc Linh','FEMALE','2003-08-19',163,51,'Đà Nẵng','Thích vẽ, đọc tiểu thuyết và tìm những quán cà phê yên tĩnh.'],
    ['nu02','Trần Thảo Vy','FEMALE','2001-03-07',166,54,'Huế','Thích yoga, nấu ăn và chụp ảnh những điều nhỏ xinh.'],
    ['nu03','Lê Khánh An','FEMALE','2004-02-25',160,48,'Quảng Nam','Mê phim hoạt hình, làm bánh và đi dạo cuối tuần.'],
    ['nu04','Phạm Bảo Ngọc','FEMALE','2000-12-04',168,56,'Hà Nội','Thích bơi lội, âm nhạc acoustic và khám phá thành phố.'],
    ['nu05','Đặng Mai Chi','FEMALE','2002-07-15',164,52,'TP. Hồ Chí Minh','Thích du lịch, chăm cây và trò chuyện về sách.']
];

function avatar(index, female) {
    const backgrounds=['#d9e7e3','#ece0d3','#dce4f2','#f1dfdc','#e5e3d2'];
    const shirts=['#35615c','#967250','#4e6389','#995167','#6c7652'];
    const skins=['#edb98d','#d99d73','#f0c9a6','#c98d68','#e7b28d'];
    const hairs=['#30272b','#4b3026','#242936','#5c3932','#342a24'];
    const c=index%5, skin=skins[c], hair=hairs[c];
    const backHair=female ? `<path d="M124 220 Q115 80 240 80 Q367 80 356 230 L365 390 L113 390Z" fill="${hair}"/>` : '';
    const fringe=female ? `<path d="M141 207 Q139 109 238 108 Q335 111 339 211 Q278 199 237 148 Q207 195 141 207Z" fill="${hair}"/>` : `<path d="M143 184 Q116 105 210 89 Q286 69 330 118 L341 190 Q290 152 250 137 Q215 181 143 184Z" fill="${hair}"/>`;
    const glasses=index%3===1 ? '<g fill="none" stroke="#443b3b" stroke-width="5"><rect x="168" y="205" width="60" height="39" rx="15"/><rect x="253" y="205" width="60" height="39" rx="15"/><path d="M228 219H253"/></g>' : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="600" viewBox="0 0 480 600">
      <rect width="480" height="600" fill="${backgrounds[c]}"/><circle cx="240" cy="225" r="175" fill="#ffffff" opacity=".35"/>
      <circle cx="58" cy="480" r="100" fill="#ffffff" opacity=".22"/><circle cx="421" cy="74" r="50" fill="#ffffff" opacity=".25"/>
      ${backHair}<path d="M69 600V440Q72 357 204 340H276Q410 357 413 440V600Z" fill="${shirts[c]}"/>
      <path d="M211 289H269V356Q240 384 211 356Z" fill="${skin}"/>
      <ellipse cx="145" cy="232" rx="17" ry="26" fill="${skin}"/><ellipse cx="335" cy="232" rx="17" ry="26" fill="${skin}"/>
      <rect x="144" y="113" width="192" height="216" rx="91" fill="${skin}"/>${fringe}
      <path d="M177 203Q196 193 213 202M268 201Q285 193 303 203" stroke="${hair}" stroke-width="6" fill="none" stroke-linecap="round"/>
      <ellipse cx="198" cy="224" rx="5" ry="7" fill="#352b2b"/><ellipse cx="282" cy="224" rx="5" ry="7" fill="#352b2b"/>
      ${glasses}<path d="M239 233L233 254H244" fill="none" stroke="#b97d60" stroke-width="4" stroke-linecap="round"/>
      <path d="M215 275Q240 298 266 275" fill="none" stroke="#945849" stroke-width="5" stroke-linecap="round"/>
      <path d="M175 357L208 393L240 371L274 393L308 357" fill="none" stroke="#fff" opacity=".6" stroke-width="4"/>
      <rect x="169" y="534" width="142" height="35" rx="17" fill="#fff" opacity=".8"/>
      <text x="240" y="557" font-family="Arial,sans-serif" font-size="14" letter-spacing="3" text-anchor="middle" fill="#514746">DEMO ${String(index+1).padStart(2,'0')}</text>
    </svg>`;
}

(async()=>{
    const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
    const page=await browser.newPage({viewport:{width:480,height:600},deviceScaleFactor:1});
    try {
        for (const [index,data] of profiles.entries()) {
            const [key,name,gender,birthday,heightCm,weightKg,hometown,about]=data;
            const email=`demo.${key}@example.test`;
            const api=await request.newContext({baseURL:base});
            let csrf;
            async function token() { const r=await api.get('/api/auth/csrf'); if(!r.ok()) throw new Error('CSRF failed'); csrf=(await r.json()).token; }
            async function send(method,url,options={}) {
                const response=await api.fetch(url,{method,headers:{'X-XSRF-TOKEN':csrf},...options});
                if(!response.ok()) throw new Error(`${email}: ${method} ${url}: ${response.status()} ${await response.text()}`);
                return response.status()===204 ? null : response.json();
            }
            try {
                await token();
                let entry=manifest.accounts.find(a=>a.email===email);
                if(!entry) {
                    await send('POST','/api/auth/register',{data:{email,password,passwordConfirmation:password}});
                    entry={email,name,gender,status:'REGISTERED'}; manifest.accounts.push(entry);
                    fs.writeFileSync(manifestPath,JSON.stringify(manifest,null,2));
                }
                await send('POST','/api/auth/login',{form:{email,password}}); await token();
                const me=await send('GET','/api/auth/me');
                if(entry.userId && entry.userId!==me.userId) throw new Error('Demo account ownership mismatch');
                entry.userId=me.userId;
                if(entry.status!=='READY') {
                    const interests=await send('GET','/api/interests');
                    const chosen=[...interests].sort((a,b)=>a.id-b.id);
                    const interestIds=chosen.length ? [...new Set([0,2,5].map(offset=>chosen[(index+offset)%chosen.length].id))] : [];
                    await send('PUT','/api/profile/me',{data:{fullName:`${name} (Demo)`,birthday,gender,lookingFor:'ANY',heightCm,weightKg,hometown,currentCity:'Đà Nẵng',latitude:16.0544,longitude:108.2022,locationSource:'CITY_CENTER',bio:`Hồ sơ giả lập để thử ghép đôi. ${about}`,interestIds}});
                    await send('PUT','/api/preferences/me',{data:{minAge:18,maxAge:99,maxDistanceKm:null,cityFilter:null}});
                    const existing=await send('GET','/api/profile/me');
                    if(!existing.images.length) {
                        await page.setContent(`<html><body style="margin:0">${avatar(index,gender==='FEMALE')}</body></html>`);
                        const png=await page.screenshot({path:path.join(folder,`${key}.png`)});
                        await send('POST','/api/profile/images',{multipart:{file:{name:`demo-${key}.png`,mimeType:'image/png',buffer:png}}});
                    }
                }
                const saved=await send('GET','/api/profile/me');
                if(!saved.images.length || !saved.fullName.includes('(Demo)')) throw new Error('Incomplete demo profile');
                const photo=await api.get(saved.images[0].url); if(!photo.ok()) throw new Error('Uploaded image unavailable');
                entry.status='READY'; entry.age=saved.age; entry.imageCount=saved.images.length; entry.interestCount=saved.interests.length;
                fs.writeFileSync(manifestPath,JSON.stringify(manifest,null,2));
                console.log(`${email} | ${name} | ${saved.age} | ${saved.images.length} image | ${saved.interests.length} interests`);
                await send('POST','/api/auth/logout');
            } finally { await api.dispose(); }
        }
    } finally { await browser.close(); }
    console.log(`Completed ${manifest.accounts.filter(a=>a.status==='READY').length} demo profiles. Manifest: ${manifestPath}`);
})().catch(error=>{console.error(error.message);process.exitCode=1;});
