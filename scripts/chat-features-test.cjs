/* Offline feature checks: fake APIs only, no database, accounts or outgoing messages. */
const {JSDOM} = require(process.env.JSDOM_MODULE || 'jsdom');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const tick = () => new Promise(resolve => setTimeout(resolve, 12));
const deferred = () => { let resolve, reject; const promise = new Promise((done, fail) => {resolve = done; reject = fail;}); return {promise, resolve, reject}; };
const message = id => ({id, matchId:1, senderId:1, clientMessageId:`message-${id}`, messageType:'TEXT', content:`Tin nhắn ${id}`, revision:0, createdAt:new Date(id * 1000).toISOString()});
const item = id => ({id,senderId:1,messageType:'TEXT',excerpt:`Kết quả ${id}`,createdAt:new Date(id*1000).toISOString()});

async function fixture() {
    const html = fs.readFileSync('src/main/resources/templates/chat.html','utf8').replace('th:attr="data-match-id=${matchId}"','data-match-id="1"');
    const dom = new JSDOM(html, {url:'https://example.test/chat/1',runScripts:'outside-only'}), w = dom.window;
    await new Promise(resolve => w.addEventListener('load',resolve));
    w.CSS = {escape:value=>value}; w.HTMLElement.prototype.scrollIntoView = function () {this.dataset.scrolledTo='true';};
    const queues = new Map(), gates = new Map(), requests = [], posts = [];
    w.App = {
        node(tag,text,classes) {const node=w.document.createElement(tag);if(text!==undefined)node.textContent=text;if(classes)node.className=classes;return node;},
        requestId:()=> 'test-draft',clearProblem:target=>{target.textContent='';},renderProblem:(target,error)=>{target.textContent=error.message;},
        connectRealtime:async()=>null,subscribe:(queue,handler)=>queues.set(queue,handler),
        async api(url,options={}) {
            requests.push(url); if(options.method==='POST')posts.push({url,options});
            if(url==='/api/auth/me')return {userId:1};
            if(url==='/api/matches')return [{id:1,otherUserId:2}];
            if(url==='/api/profiles/2')return {fullName:'Nguyễn An',images:[]};
            if(url==='/api/presence/matches')return {onlineUserIds:[]};
            if(url.endsWith('/pinned'))return [];
            if(url.includes('/timeline')) {
                const page=Number(new URL(url,'https://example.test').searchParams.get('page'));
                return {items:[message(40-page*2),message(39-page*2)],calls:[],hasNext:true};
            }
            if(url.includes('/search?')) {
                const params=new URL(url,'https://example.test').searchParams,key=`${params.get('q')}:${params.get('page')}`;
                if(gates.has(key)) {const result=gates.get(key);gates.delete(key);return result.promise||result;}
                return {items:[item(1)],page:Number(params.get('page')),size:12,hasNext:false};
            }
            if(url.endsWith('/context')) {
                if(gates.has('context')) {const pending=gates.get('context');gates.delete('context');return pending.promise;}
                return {targetId:1,items:[message(1),message(2)]};
            }
            if(url.endsWith('/icebreakers'))return {sharedInterests:['Âm nhạc'],suggestions:['Chúng ta cùng thích Âm nhạc. Bạn thích bản nhạc nào?']};
            throw new Error(`Unexpected API ${url}`);
        }
    };
    w.CallDetails={terminal:[]};w.eval(fs.readFileSync('src/main/resources/static/js/chat.js','utf8'));
    w.document.dispatchEvent(new w.Event('DOMContentLoaded'));await tick();await tick();
    const doc=w.document, timeline=doc.querySelector('[data-chat-messages]');
    const search=term=>{doc.getElementById('chat-search').value=term;doc.querySelector('[data-chat-search-form]').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));};
    const resultIds=()=>[...doc.querySelectorAll('[data-search-message-id]')].map(button=>Number(button.dataset.searchMessageId));
    const timelineIds=()=>[...timeline.querySelectorAll('[data-message-id]')].map(row=>Number(row.dataset.messageId));
    return {dom,w,doc,gates,queues,requests,posts,search,resultIds,timelineIds,timeline};
}

async function check(name,test) {const f=await fixture();try {await test(f);console.log(`PASS ${name}`);}finally{f.dom.window.close();}}
(async()=>{
    await check('stale search cannot overwrite a newer query, literal wildcards and pagination remain intact',async f=>{
        const stale=deferred();f.gates.set('cũ:0',stale);f.search('cũ');
        f.gates.set('%_!:0',{items:[item(2)],page:0,size:12,hasNext:true});f.search('%_!');await tick();
        stale.resolve({items:[item(1)],page:0,size:12,hasNext:false});await tick();assert.deepEqual(f.resultIds(),[2]);
        assert.ok(f.requests.some(url=>url.includes('/search?') && new URL(url,'https://example.test').searchParams.get('q') === '%_!'));
        f.gates.set('%_!:1',{items:[item(2),item(3)],page:1,size:12,hasNext:false});
        f.doc.querySelector('[data-chat-search-more]').click();await tick();assert.deepEqual(f.resultIds(),[2,3]);
        assert.equal(f.doc.querySelector('[data-chat-search-more]').hidden,true);
    });
    await check('opening an old result merges context and preserves recent history, next history page and editable draft',async f=>{
        f.timeline.querySelector('[data-chat-older]').click();await tick();
        f.doc.getElementById('chat-text').value='Bản nháp vẫn còn';f.search('Tin');await tick();
        f.doc.querySelector('[data-search-message-id]').click();await tick();
        assert.deepEqual(f.timelineIds(),[1,2,37,38,39,40]);assert.equal(f.doc.getElementById('chat-text').value,'Bản nháp vẫn còn');
        assert.equal(f.timeline.querySelector('[data-message-id="1"]').dataset.scrolledTo,'true');
        f.timeline.querySelector('[data-chat-older]').click();await tick();assert.ok(f.requests.some(url=>url.includes('timeline?page=2')));
        assert.deepEqual(f.timelineIds(),[1,2,35,36,37,38,39,40]);assert.equal(f.posts.length,0);
    });
    await check('realtime recall removes its search preview without hiding the chat timeline',async f=>{
        f.search('Tin');await tick();assert.deepEqual(f.resultIds(),[1]);
        f.queues.get('/user/queue/chat-updated')({body:JSON.stringify({...message(1),revision:1,recalledAt:new Date().toISOString(),content:null})});
        assert.deepEqual(f.resultIds(),[]);assert.deepEqual(f.timelineIds(),[39,40]);
        assert.equal(f.timeline.querySelectorAll('.chat-filtered').length,0);
    });
    await check('clearing search invalidates a pending context jump and keeps the draft',async f=>{
        f.search('Tin');await tick();const pending=deferred();f.gates.set('context',pending);
        f.doc.getElementById('chat-text').value='Đang viết';f.doc.querySelector('[data-search-message-id]').click();
        f.doc.querySelector('[data-chat-search-clear]').click();pending.resolve({targetId:1,items:[message(1)]});await tick();
        assert.deepEqual(f.timelineIds(),[39,40]);assert.equal(f.doc.getElementById('chat-text').value,'Đang viết');
        assert.equal(f.doc.querySelector('[data-chat-search-panel]').hidden,true);
    });
    await check('the latest selected result wins when context requests resolve out of order',async f=>{
        f.gates.set('Tin:0',{items:[item(1),item(2)],page:0,size:12,hasNext:false});f.search('Tin');await tick();
        const older=deferred(),newer=deferred();
        f.gates.set('context',older);f.doc.querySelector('[data-search-message-id="1"]').click();
        f.gates.set('context',newer);f.doc.querySelector('[data-search-message-id="2"]').click();
        newer.resolve({targetId:2,items:[message(2)]});await tick();
        older.resolve({targetId:1,items:[message(1)]});await tick();
        assert.deepEqual(f.timelineIds(),[2,39,40]);
        assert.equal(f.doc.activeElement,f.timeline.querySelector('[data-message-id="2"]'));
        assert.equal(f.timeline.querySelectorAll('.chat-search-target').length,1);
        assert.ok([...f.doc.querySelectorAll('[data-search-message-id]')].every(button=>!button.disabled));
    });
    await check('an obsolete context error cannot replace the latest result status',async f=>{
        f.gates.set('Tin:0',{items:[item(1),item(2)],page:0,size:12,hasNext:false});f.search('Tin');await tick();
        const pending=deferred();f.gates.set('context',pending);f.doc.querySelector('[data-search-message-id="1"]').click();
        f.doc.querySelector('[data-search-message-id="2"]').click();await tick();
        pending.reject(new Error('Lỗi cũ'));await tick();
        assert.match(f.doc.querySelector('[data-chat-search-count]').textContent,/Đã mở thêm đoạn hội thoại/);
    });
    await check('a failed context request can be retried without losing the draft',async f=>{
        f.search('Tin');await tick();const pending=deferred();f.gates.set('context',pending);
        f.doc.getElementById('chat-text').value='Bản nháp';const button=f.doc.querySelector('[data-search-message-id]');button.click();
        pending.reject(new Error('Mất kết nối'));await tick();
        assert.equal(button.disabled,false);assert.match(f.doc.querySelector('[data-chat-search-count]').textContent,/Chọn lại kết quả/);
        assert.deepEqual(f.timelineIds(),[39,40]);button.click();await tick();
        assert.deepEqual(f.timelineIds(),[1,2,39,40]);assert.equal(f.doc.getElementById('chat-text').value,'Bản nháp');assert.equal(f.posts.length,0);
    });
    await check('search failure releases loading controls and allows retry and empty results',async f=>{
        const pending=deferred();f.gates.set('Tin:0',pending);f.search('Tin');
        pending.reject(new Error('Mạng tạm mất'));await tick();
        assert.equal(f.doc.querySelector('[data-chat-search-panel]').getAttribute('aria-busy'),'false');
        assert.equal(f.doc.querySelector('[data-chat-search-form] [type=submit]').disabled,false);
        f.gates.set('Tin:0',{items:[],page:0,size:12,hasNext:false});f.search('Tin');await tick();
        assert.deepEqual(f.resultIds(),[]);assert.match(f.doc.querySelector('[data-chat-search-count]').textContent,/Không tìm thấy/);
        assert.equal(f.doc.querySelector('[data-chat-search-more]').hidden,true);assert.equal(f.posts.length,0);
    });
    await check('shared-interest icebreakers append an editable draft and never send it',async f=>{
        const details=f.doc.querySelector('[data-icebreakers]');details.open=true;details.dispatchEvent(new f.w.Event('toggle'));await tick();
        f.doc.getElementById('chat-text').value='Chào bạn!';f.doc.querySelector('.chat-icebreaker').click();
        assert.match(f.doc.getElementById('chat-text').value,/^Chào bạn! Chúng ta cùng thích Âm nhạc/);
        assert.equal(details.open,false);assert.equal(f.posts.length,0);
        assert.equal(f.doc.activeElement,f.doc.getElementById('chat-text'));
    });
    await check('back navigation resets pending search controls and refreshes results without losing draft',async f=>{
        const pending=deferred();f.gates.set('Tin:0',pending);f.search('Tin');f.doc.getElementById('chat-text').value='Giữ bản nháp';
        assert.equal(f.doc.querySelector('[data-chat-search-form] [type=submit]').disabled,true);
        f.w.dispatchEvent(new f.w.PageTransitionEvent('pagehide',{persisted:true}));
        assert.equal(f.doc.querySelector('[data-chat-search-form] [type=submit]').disabled,false);
        assert.equal(f.doc.querySelector('[data-chat-search-panel]').getAttribute('aria-busy'),'false');
        pending.resolve({items:[item(9)],page:0,size:12,hasNext:false});await tick();
        f.w.dispatchEvent(new f.w.PageTransitionEvent('pageshow',{persisted:true}));await tick();
        assert.deepEqual(f.resultIds(),[1]);assert.equal(f.doc.getElementById('chat-text').value,'Giữ bản nháp');
    });
})().catch(error=>{console.error(error);process.exitCode=1;});
