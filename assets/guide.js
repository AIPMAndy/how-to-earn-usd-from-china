
/* Navigation, local language preference and public links. Personal inputs never enter a link. */
(() => {
  const init = () => {
    const by = id => document.getElementById(id);
    const all = sel => Array.from(document.querySelectorAll(sel));
    const root = document.documentElement;
    const prefs = 'freekit.career.language';
    const params = new URLSearchParams(location.search);
    let preferred = params.get('lang');
    if (!['en','zh','zh-CN'].includes(preferred)) {
      try { preferred = localStorage.getItem(prefs); } catch {}
    }
    let english = preferred === 'en' || (!preferred && !/^zh/i.test(navigator.language || 'zh'));
    const t = (zh,en) => english ? en : zh;
    const locale = by('locale');
    const canonical = document.querySelector('link[rel="canonical"]').href;
    const title = document.title;
    const summary = document.querySelector('meta[name=description]');
    const abstract = summary.content;
    const menu = by('quick-menu'), toggle = by('show-menu');
    const close = () => { toggle.setAttribute('aria-expanded','false'); menu.hidden=true; };
    toggle.onclick = () => {
      if (!menu.hidden) return close();
      menu.hidden=false;
      toggle.setAttribute('aria-expanded','true');
    };
    document.addEventListener('click', e => { if (!toggle.contains(e.target)) close(); });
    document.addEventListener('keydown', e => {
      if (e.key==='Escape' && !menu.hidden) { close(); toggle.focus(); }
    });
    by('mast').addEventListener('focusout', e => { if (!by('mast').contains(e.relatedTarget)) close(); });
    const back = by('return-link');
    const setBack = () => { back.hidden = scrollY < window.innerHeight; };
    setBack();
    addEventListener('scroll', setBack, {passive:true});
    const handle=by('copy-handle'), copyLabel=handle.querySelector('[data-en]');
    const notice=by('copied');
    let timer;
    function clearCopyFeedback(){
      clearTimeout(timer);
      if(copyLabel.hasAttribute('data-zh')) copyLabel.textContent=t(copyLabel.dataset.zh,copyLabel.dataset.en);
      notice.textContent='';
    }
    const copy = async (value, message, button) => {
      if(button.hasAttribute('aria-busy')) return;
      clearCopyFeedback();
      button.setAttribute('aria-busy','true');
      const waiting=setTimeout(()=>{ notice.textContent=t('正在复制…','Copying…'); },200);
      try {
        await navigator.clipboard.writeText(value);
        notice.textContent=message();
        if(button===handle) copyLabel.textContent=t('已复制 AIPMAndy','Copied AIPMAndy');
      } catch {
        notice.textContent='';
        if(button===handle) copyLabel.textContent=t('手动复制 AIPMAndy','Select AIPMAndy');
        by('manual-text').value=value;
        by('manual').showModal();
        by('manual-text').focus();
        by('manual-text').select();
      } finally {
        clearTimeout(waiting);
        button.removeAttribute('aria-busy');
        clearTimeout(timer);
        timer=setTimeout(clearCopyFeedback,2600);
      }
    };
    by('manual-close').onclick = () => by('manual').close();
    handle.onclick=()=>copy('AIPMAndy',()=>t('已复制微信号 AIPMAndy','Copied WeChat ID AIPMAndy'),handle);
    const choices = all('#lead [data-choice]');
    const pick = params.get('topic');
    let active = choices.findIndex(b=>b.dataset.choice===pick);
    if (active<0) active=Math.max(0,choices.findIndex(b=>b.getAttribute('aria-pressed')==='true'));
    by('public-link').onclick = () => {
      const url = new URL(canonical);
      if (choices.length) url.searchParams.set('topic',choices[active].dataset.choice);
      url.searchParams.set('lang',t('zh','en'));
      copy(url.href, ()=>t('已复制公开链接，不含个人记录','Public link copied. Your records stay private.'),by('public-link'));
    };
    let refreshPractice;
    // Drafts are never persisted. Only the public exercise and language may enter a link.
    function mountPractice(config) {
      const box=by('practice-note'), fields=[by('note-left'),by('note-right')];
      const labels=fields.map(el=>by(el.id+'-label'));
      const drafts=new Map(), question=by('note-question'), when=by('note-window');
      const money=config.mode==='quote'?[by('rate0'),by('rate1')]:config.mode==='compare'?[by('gross0'),by('gross1')]:[];
      const topic=()=>choices.length?choices[active].dataset.choice:Object.keys(config.cases)[0];
      const referred=params.get('from')==='exercise';
      const invalidTopic=pick!==null && !choices.some(item=>item.dataset.choice===pick);
      const eventName='freekit:practice';
      const source=referred&&!invalidTopic?'exercise':document.referrer?'referral':'direct';
      function signal(action) {
        window.dispatchEvent(new CustomEvent(eventName,{detail:{guide:config.site,action,source}}));
      }
      let current='',ready=false,numberError=null;
      const complete=new Set();
      const result=by('note-preview'), feedback=by('practice-feedback'), response=by('note-response');
      const output=(a,b)=>{
        const text=(z,e)=>t(z,e).replace(/\{([ab])\}/g,(_,key)=>key==='a'?a:b);
        if (money.length) {
          numberError=money.find(el=>el.value.trim()===''||!el.validity.valid);
          if (numberError) return t('请先在上面补齐两项有效数字。','Check both numbers in the calculator above.');
          if (config.mode==='quote') return 'Hi,\n\nI can deliver '+a+'.\n\nEstimate: '+money[0].value+' hours × USD '+money[1].value+'/hour = USD '+by('amount').textContent.trim().replace(/^\$/,'')+' before fees and taxes.\n\nTiming and revisions: '+b+'.\nPlease confirm the scope before I begin.';
        }
        return labels[0].textContent+'\n'+a+'\n\n'+labels[1].textContent+'\n'+b;
      };
      function draw(){
        const values=fields.map((el,j)=>el.value.trim()||'〔'+labels[j].textContent+'〕');
        const draft=output(...values);
        const example=money.length&&!numberError&&money.every(el=>el.valueAsNumber===Number(el.defaultValue));
        const sampleLabel=config.mode==='quote'?'Example figures':t('示例金额','Example figures');
        result.textContent=(example?'['+sampleLabel+']\n\n':'')+draft;
        result.lang=config.mode==='quote'&&!numberError?'en':root.lang;
        ready=!numberError&&fields.every(el=>el.value.trim());
        by('note-state').textContent=example?t('示例金额','Example'):ready?t('已填好','Ready'):t('预览','Preview');
        if(ready&&box.open&&!complete.has(current)){
          complete.add(current);signal('draft_ready');
        }
      }
      function sync(){
        const next=topic(), recipe=config.cases[next];
        if(current!==next){
          if(current)drafts.set(current,fields.map(el=>el.value));
          current=next;
          fields.forEach((el,j)=>{el.value=drafts.get(next)?.[j]||'';el.removeAttribute('aria-invalid');});
        }
        by('practice-label').textContent=t(config.mode==='compare'?'整理'+recipe[0][0]:'写一份'+recipe[0][0],recipe[0][1]+' · Draft your own');
        by('practice-hint').textContent=t(...config.purpose);
        by('note-title').textContent=t(...recipe[0]);
        labels.forEach((el,j)=>el.textContent=t(...recipe[j+1]));
        by('note-consult-title').textContent=t('需要反馈？了解','Explore ')+t(...config.service[0]);
        by('note-scope').textContent=t(...config.service[1]);
        feedback.textContent=response.textContent='';
        if(referred){
          const welcome=by('practice-arrival');
          welcome.hidden=false;
          welcome.textContent=invalidTopic?t('原主题已变更，已打开默认练习。可在上方重新选择。','That topic has changed. This is the default exercise. You can choose another one above.'):t('你收到的是空白练习。填入自己的内容，即可复制或下载。','You’ve opened a blank exercise. Add your own details to copy or save a draft.');
        }
        draw();
      }

      const service=by('note-service');
      service.href='https://metaver.vip/services#'+config.target;
      service.addEventListener('click',()=>signal('service_open'));
      box.addEventListener('toggle',()=>{if(box.open)signal('exercise_open');});
      fields.concat(money).forEach(el=>el.addEventListener('input',()=>{
        if(fields.includes(el)&&el.value.trim())el.removeAttribute('aria-invalid');
        feedback.textContent='';
        draw();
      }));
      by('clear-cash')?.addEventListener('click',()=>queueMicrotask(draw));
      function validate(){
        draw();
        fields.forEach(el=>el.setAttribute('aria-invalid',String(!el.value.trim())));
        const missing=fields.find(el=>!el.value.trim());
        if(!ready){
          feedback.textContent=numberError?result.textContent:t('请补齐两项内容后再带走成稿。','Fill in both fields before copying or saving.');
          (numberError||missing).focus();
        }
        return ready;
      }
      async function take(id,value,message,action,area=feedback){
        const button=by(id);
        if(button.hasAttribute('aria-busy'))return;
        area.textContent=t('正在复制…','Copying…');
        await copy(value,()=>message,button);
        if(by('manual').open){
          area.textContent=t('自动复制未获允许，请在弹窗中手动复制。','Clipboard unavailable. Select and copy the text manually.');
        }else{
          area.textContent=message;signal(action);
        }
      }
      by('note-copy').onclick=()=>{if(validate())take('note-copy',result.textContent,t('成稿已复制，可粘贴后再编辑。','Draft copied. You can edit it after pasting.'),'draft_copied');};
      by('note-save').onclick=()=>{
        if(!validate())return;
        try{
          const a=document.createElement('a');
          a.href=URL.createObjectURL(new Blob([result.textContent+'\n'],{type:'text/plain;charset=utf-8'}));
          a.download=config.site+'-'+current+'.txt';
          document.body.append(a);a.click();a.remove();
          setTimeout(()=>URL.revokeObjectURL(a.href),30000);
          feedback.textContent=t('已请求下载。若未保存，请复制成稿。','Download requested. You can copy the draft if it doesn’t save.');
          signal('download_requested');
        }catch{feedback.textContent=t('此处无法下载，请复制成稿。','Download unavailable. Copy the draft instead.');}
      };
      by('note-share').onclick=()=>{
        const url=new URL(canonical);
        if(choices.length)url.searchParams.set('topic',current);
        url.searchParams.set('lang',t('zh','en'));
        url.searchParams.set('from','exercise');url.hash='practice-note';
        take('note-share',url.href,t('已复制空白练习链接，不含填写内容。','Blank exercise link copied. Your entries stay private.'),'blank_link_copied');
      };
      by('note-consult').addEventListener('toggle',e=>{if(e.target.open)signal('coaching_details');});
      by('note-id').onclick=()=>take('note-id','AIPMAndy',t('已复制微信号 AIPMAndy。','Copied WeChat ID AIPMAndy.'),'wechat_copied',response);
      [question,when].forEach(el=>el.addEventListener('input',()=>{el.removeAttribute('aria-invalid');response.textContent='';}));
      by('note-pitch').onclick=()=>{
        const empty=[question,when].find(el=>!el.value.trim());
        if(empty){
          response.textContent=empty===question?t('请写下想请教的具体问题。','Please add your question.'):t('请选择期望时间。','Choose a timeframe.');
          empty.setAttribute('aria-invalid','true');empty.focus();return;
        }
        const pitch=t('Andy 你好，我想了解','Hi Andy, I’m interested in ')+t(...config.service[0])+t('。','. ')+
          '\n'+question.value.trim()+'\n'+t('期望时间为','Preferred timing is ')+when.selectedOptions[0].textContent+
          '\n'+t('请介绍服务方式、费用和可约时间。','Could you share the format, fee and availability?');
        take('note-pitch',pitch,t('已复制，尚未发送。可自行粘贴到微信。','Copied, not sent. Paste into WeChat if you wish.'),'inquiry_copied',response);
      };
      if(location.hash==='#practice-note')box.open=true;
      return sync;
    }

    function choose(n) {
      active=(n + choices.length) % choices.length;
      choices.forEach((b,i) => b.setAttribute('aria-pressed', String(i===active)));
      all('#lead [data-panel]').forEach((p,i) => {p.hidden=i!==active;});
      update();
      refreshPractice?.();
    }
    choices.forEach((b,i) => b.addEventListener('click', () => choose(i)));
    const change = node => node.dispatchEvent(new Event('change',{bubbles:true}));
    const resetSearch = node => { node.value=''; node.dispatchEvent(new Event('input',{bubbles:true})); };

    const rates=[by('rate0'),by('rate1')];
    const notes=rates.map(el=>{
      const note=document.createElement('p');
      note.className='field-note';
      note.id=el.id+'-error';
      note.hidden=true;
      el.closest('label').after(note);
      return note;
    });
    function update(){
      const names=[t('预计工时','Estimated hours'),t('每小时报价','Hourly rate')];
      const empty=rates.every(el=>!el.value && !el.validity.badInput);
      let valid=!empty;
      rates.forEach((el,i)=>{
        const note=notes[i];
        const wrong=!empty && (!el.value || !el.validity.valid);
        note.hidden=!wrong;
        if(wrong){
          valid=false;
          note.textContent=names[i]+t('需填 0 至 100,000 的数字。',' must be a number from 0 to 100,000.');
          el.setAttribute('aria-invalid','true');
          el.setAttribute('aria-describedby',note.id);
        }else{
          note.textContent='';
          el.removeAttribute('aria-invalid');
          el.removeAttribute('aria-describedby');
        }
      });
      const amount=rates[0].valueAsNumber*rates[1].valueAsNumber;
      const out=by('amount');
      out.textContent=valid ? new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(amount)
        : empty ? t('请填写工时和单价','Enter hours and rate') : t('请核对输入','Check inputs');
      out.classList.toggle('compact',out.textContent.length>15);
    }
    rates.forEach(el=>el.addEventListener('input',update));


    // Localize the original tools while preserving form values, native listeners and saved data.
    const strings = {
    "客户从海外来，最后要完成一整笔交易。平台和工具是中间环节，真正决定这门生意能否成立的是有没有客户需求、能不能交付、钱怎么回来。": "Start with a customer who has a problem you can solve. Agree on the work, how to deliver it and how you will get paid.",
    "看客户现在为什么付钱，定位自己能解决的一件事。": "Identify one problem customers already pay to solve.",
    "写清服务范围、报价、时间、修改和验收方式。": "Agree on scope, price, timing, revisions and acceptance criteria.",
    "客户确认成果，按约定付款，保留合同与记录。": "Get approval, collect payment as agreed and keep a copy of the contract and receipts.",
    "按业务性质选择渠道，处理外汇、发票和税务。": "Check payment, currency exchange, invoicing and tax requirements for your work.",
    "把常见的七个卡点拆成具体答案。这次内容增加了按身份选路、报价交付、30 天计划和失败情形。": "Explore seven common hurdles, from choosing a service to delivering a first project.",
    "根据已有经验选择一项可验收的服务，避免一开始就陷入注册公司、学工具的流程。": "Pick a service you know how to deliver and define how the client will accept it.",
    "从真实客户需求到定价、权限、交付与付款，写明需要留下哪些材料。": "See what to keep from the first conversation through pricing, access, delivery and payment.",
    "没有客户回应、价格谈不拢、收款资格不符，都有对应的处理方法和风险边界。": "Troubleshoot unanswered messages, stalled negotiations and payment eligibility.",
    "不同职业有不同的起点。已经有技术、产品、运营、设计和外贸经验的人，优先沿着原来的专业能力找客户。": "Look for clients who need the skills you already use in your work.",
    "01 / 产品、职业、行业知识": "01 / Product or industry specialists",
    "一次诊断、求职辅导、AI 工作流程评估": "A review, career coaching or an AI workflow assessment",
    "适合客户　海外华人、创业团队 ↗": "Clients · Chinese speakers abroad or startups ↗",
    "02 / 开发者、AI 产品经理": "02 / Developers and AI product managers",
    "内部工具、信息流转、客户支持工作流": "Internal tools, data transfers or support workflows",
    "适合客户　SaaS、小型企业 ↗": "Clients · SaaS teams or small businesses ↗",
    "03 / 设计、剪辑": "03 / Designers and editors",
    "品牌视觉、落地页、短视频": "Brand assets, landing pages or short videos",
    "适合客户　商家、内容团队 ↗": "Clients · Retailers or content teams ↗",
    "04 / 运营、内容、SEO": "04 / Content, operations and SEO",
    "内容生产、网站优化、增长分析": "Content, site improvements or growth analysis",
    "适合客户　海外品牌、独立开发者 ↗": "Clients · Brands abroad or independent developers ↗",
    "05 / 制造、采购、外贸": "05 / Sourcing and foreign trade",
    "供应商调研、样品、跟单与质检": "Supplier research, samples, order tracking or quality checks",
    "适合客户　海外进口商、电商卖家 ↗": "Clients · Importers or online retailers ↗",
    "06 / 双语专业人士": "06 / Bilingual specialists",
    "技术资料、产品帮助文档、行业研究": "Technical documentation, product help or research",
    "适合客户　软件、制造企业 ↗": "Clients · Software or manufacturing companies ↗",
    "07 / 专业内容作者": "07 / Specialist writers",
    "模板、知识库、工具、课程": "Templates, reference libraries, tools or courses",
    "适合客户　有明确问题的用户 ↗": "Clients · People with a specific problem ↗",
    "08 / 长期维护产品的团队": "08 / Product teams",
    "订阅软件、插件、API 服务": "Subscriptions, plugins or APIs",
    "适合客户　高频重复需求的企业 ↗": "Clients · Companies with recurring needs ↗",
    "海外接单平台、海外企业直接付款、网站销售数字产品，对应的账户要求和收款路径可能不同。先确认自己属于哪种交易，再去申请工具。": "Platforms, direct client payments and product sales may have different requirements. Check which applies before opening an account.",
    "海外客户": "Client abroad",
    "平台或银行": "Platform or bank",
    "境内账户": "Domestic account",
    "记账与纳税": "Records and taxes",
    "已有五年以上工作经验的人，我更推荐先卖明确范围的专业服务。做开发就卖一个小工具，做运营就卖一次诊断，做 AI 产品就帮助团队理清一个工作流。": "If you have several years of experience, start with a small, clearly defined service. You might build a tool, review an operation or map an AI workflow.",
    "海外客户是否愿意付款，要靠真实询价和交付验证。第一笔订单不追求有多大，重点是完整走完报价、付款、交付、验收和收款。": "Test demand with real enquiries. Use your first order to practise quoting, agreeing on payment terms, delivering the work, securing approval and collecting payment.",
    "客户想解决的问题": "The problem",
    "一件具体的事": "One specific need",
    "服务的边界": "The scope",
    "范围、价格和期限": "Work, price and deadline",
    "最终交付内容": "The deliverables",
    "成果、文档与验收": "Output, documentation and approval",
    "客户后续需要": "Follow-up",
    "复购、维护与转介绍": "Repeat work, maintenance and referrals",
    "这是行动清单，不承诺一个月赚到多少。你能控制的是服务、作品、触达和交付，客户是否成交需要市场验证。": "Use this plan to test demand. It makes no promise of a sale or an income.",
    "选行业、找需求、做样例，确定一个可收费的服务。": "Pick a market, find a need and build a sample of one paid service.",
    "写作品页、报价、合同范围和初步收款资格清单。": "Prepare a portfolio page, quote, scope of work and payment checklist.",
    "用一个主要渠道匹配有效需求，发送定制信息并记录反馈。": "Try one channel. Tailor each message and record the replies.",
    "有订单就按约验收；没有订单就检查定位、作品与渠道。": "If you land an order, deliver it as agreed. Otherwise, review your offer, sample and channel.",
    "新版把 D01 到 D30 的动作、预期产出、收款材料和常见失败原因都写出来了。": "The original plan covers daily actions, outputs, payment records and common mistakes.",
    "从需求到报价和收款，把每一步具体要留的东西讲清楚。": "See what to keep from first contact through quoting and payment.",
    "原版出版物 · 2026-11-13": "Original edition · 13 Nov 2026",
    "遇到过真实的海外客户？欢迎补充可公开、可查证的经验。": "Have you worked with clients abroad? Share an example others can check and that you have permission to publish.",
    "参与完善攻略 ↗": "Contribute ↗",
    "可以先看完整攻略。想讨论具体业务定位、AI 工作流、报价和职业转型，也可以看我的个人网站或微信交流。": "Start with the full guide. For help with pricing, AI workflows or career changes, see my website or contact me on WeChat.",
    "做过多年 B 端 AI 产品，也做过职业咨询、AI 应用和开源内容。现在持续探索如何把已有的专业能力带到更广的客户市场。": "I’ve worked in business AI products, career coaching and open source. I’m exploring how professionals can reach a wider market.",
    "想了解我的 AI 产品、咨询和职业陪跑服务，可以访问个人网站。想交流海外业务、AI 项目或职业转型，可以加我的微信。": "Visit my site for AI and career services. You can also find me on WeChat.",
    "个人网站 metaver.vip ↗": "Personal site · metaver.vip ↗",
    "© 2026 AI酋长Andy · 中国人赚美金保姆级攻略": "© 2026 Andy · Freelancing from China",
    "官方来源": "Official sources",
    "完整文章": "Full guide (Chinese)",
      "打开七步成交法 →": "Seven steps to a sale ↗",
      "看常见失败情形 →": "Common mistakes ↗",
      "用路线筛选器 →": "Choose a route →",
      "查看八条路线的详细分析 ↗": "Explore all eight routes ↗",
      "查看收款与税务指南 ↗": "Payment and tax sources ↗",
      "查看找客户和报价的具体方法 ↗": "Finding clients and quoting ↗",
      "打开 30 天行动表 ↗": "Open the 30-day plan ↗",
      "阅读全文中的具体安排 ↗": "Read the schedule ↗",
      "税前参考回款、汇率假设与工时核算": "Check fees, exchange rates and hours",
      "真实需求与合同": "Real demand and contracts",
      "资格、实名、交易审核": "Eligibility and verification",
      "按业务性质结算": "Settlement terms",
      "收入、成本、凭证": "Revenue, costs and records",
      "范围、验收、付款节点和售后": "Scope, delivery, payment and ongoing support",
      "怎么介绍服务和回复询价": "Introduce your service and answer enquiries",
      "合同、支付凭证、结汇与申报": "Contracts and payment records",
      "平台资格、支付与中国法规原文": "Official platform and local rules",
    "全部": "All",
    "全部章节": "All chapters",
    "复制微信号": "Copy WeChat ID",
    "微信": "WeChat",
    "微信 AIPMAndy": "WeChat AIPMAndy",
    "微信 AIPMAndy · 复制": "WeChat AIPMAndy · Copy",
    "个人官网": "Personal site",
    "公司官网": "Company site",
    "星觉科技官网": "Company site",
    "个人网站": "Personal site",
    "作者官网": "About Andy",
    "个人网站 ↗": "Personal site ↗",
    "GitHub 项目 ↗": "GitHub ↗",
    "咨询与陪跑 ↗": "Coaching ↗",
    "AI酋长Andy": "Andy",
    "导出进度": "Export",
    "导入进度": "Import",
    "打印": "Print",
    "完成凭证": "Evidence",
    "完成凭证：": "Evidence",
    "具体怎么做": "Action",
    "卡住怎么办": "If you get stuck",
    "受阻怎么办": "If you get stuck",
    "阅读本章完整攻略 ↗": "Read this chapter in Chinese ↗",
    "搜索任务": "Search tasks",
    "搜索任务、行动或困难": "Search tasks",
    "筛选章节": "Filter by chapter",
    "章节筛选": "Filter by chapter",
    "行动卡": "Task cards",
    "辅助决策工具": "Decision tools",
    "没有符合条件的任务，换个关键词试试。": "No matching tasks. Try another keyword.",
    "重置筛选": "Clear filters",
    "电影": "Films",
    "书籍": "Books",
    "电视剧": "Series",
    "纪录片": "Documentaries",
    "关闭详情": "Close details",
    "♡ 加入收藏": "♡ Save",
    "♥ 已收藏": "♥ Saved",
    "♥ 取消收藏": "♥ Unsave",
    "○ 标记已完成": "○ Mark done",
    "✓ 取消完成": "✓ Undo",
    "✓ 已完成": "✓ Done",
    "全部作品": "All titles",
    "联系 Andy": "Contact Andy",
    "完整攻略": "Full guide",
    "打开模板 ↗": "Open template ↗",
    "入门": "Beginner",
    "进阶": "Intermediate",
    "挑战": "Advanced",
    "管理": "Management",
    "面试": "Interviews",
    "跳槽": "Switch jobs",
    "谈薪": "Negotiation",
    "晋升": "Promotion",
    "保证发薪月数": "Guaranteed pay periods",
    "复制话术": "Copy script",
    "关闭": "Close",
    "深色模式": "Dark mode",
    "浅色模式": "Light mode",
    "最后整理：2026-10-12。薪酬和职位的法律、商业与个案限制须自行核对。": "Updated 12 October 2026. Check the terms and rules for your own situation.",
    "知道自己应该卖什么": "Choose a service",
    "知道第一单怎么成交": "Win a first order",
    "知道什么时候该停下来": "Know when to pause",
    "明确卖什么": "Define your service",
    "准备成交材料": "Prepare your pitch",
    "接触真实客户": "Speak to potential clients",
    "报价、交付或复盘": "Quote, deliver or review",
    "每天具体做什么": "Daily steps",
    "已经有技能，但不知道怎样卖到海外": "Have a skill you want to offer overseas?",
    "个人网站与微信": "Website and WeChat",
    "当前条件下没有任务，可重置筛选查看全部任务。": "No matches. Clear filters to see all tasks.",
    "下载原始异常记录": "Download original records",
    "确认替换旧记录": "Confirm replacement",
    "手动标记岗位当前阶段，系统保存你曾达到的最高阶段，粗略展示各环节推进情况。": "Update each application by hand. The tracker remembers the furthest stage you reached.",
    "以你手动标记的「曾到达最高阶段」统计；它假定流程逐级推进，跳步会高估中间阶段，不能算真实转化率。": "Counts assume you went through each earlier stage. Skipping steps can overstate intermediate totals.",
    "第1周期初可动用现金（元）": "Cash at the start of week 1 (CNY)",
    "导出我填的13周CSV ↓": "Export my 13 weeks (CSV) ↓",
    "📅 13周真实现金流表": "13-week cash flow",
    "成果证据台账": "Evidence log",
    "升职加薪一页纸": "One-page promotion case",
    "面试案例卡": "Interview story cards",
    "Offer 对比决策表": "Offer comparison",
    "轻量开始": "A quick start",
    "长期积累": "Long-term practice",
    "微信 AIPMAndy ↗": "WeChat AIPMAndy ↗",
    "20条岗位定价表": "Compare 20 roles",
    "STAR成果故事": "STAR examples",
    "晋升沟通话术": "Promotion script",
    "谈薪话术": "Salary script",
    "Offer核对清单": "Offer checklist",
    "5行结果周报": "Five-line weekly update",
    "我适合哪条美元收入路线": "Which service fits your skills?",
    "选一下你已有的能力和时间，马上给出起步建议。它是一套职业经验匹配规则，不收集或上传你的个人资料。": "Pick your skills and availability for a starting suggestion. Your choices stay on this device.",
    "你最擅长什么": "Your strongest skill",
    "产品、AI、咨询": "Product, AI or consulting",
    "编程、技术开发": "Software engineering",
    "设计、视频制作": "Design and video",
    "内容、运营、营销": "Content or marketing",
    "外贸、制造、供应链": "Trade, manufacturing or logistics",
    "没有成熟作品，还在积累": "Building my portfolio",
    "每周能安排多长时间": "Weekly availability",
    "不到 5 小时": "Under 5 hours",
    "5—15 小时": "5–15 hours",
    "15 小时以上": "Over 15 hours",
    "目前有什么能展示的成果": "Can you show your work?",
    "有可公开作品或授权案例": "Yes, with permission",
    "暂时没有": "Not yet",
    "推荐的是起步方向，不代表客户需求、平台账号与支付资格已经验证。": "You will still need to check demand and your eligibility to use a platform or payment service.",
    "专业咨询或 AI 工作流": "Consulting or AI workflows",
    "先卖一个业务问题诊断，交付流程图、风险和改进建议。适合已有产品与行业经验的人。": "Offer one workflow review. Deliver a process map, a list of risks and specific improvements.",
    "小型开发与自动化": "Small automation project",
    "先做一个指定输入输出、带测试和说明文档的小工具，单次交付边界要清楚。": "Build one tool with agreed inputs, outputs, tests and documentation. Define the handover.",
    "设计与视频交付": "Design or video package",
    "先把落地页、品牌素材或视频做成固定范围的交付包，明确修改次数与版权。": "Package one landing page, brand kit or video. Agree on revisions and usage rights.",
    "内容与增长服务": "Content and growth",
    "从一次网站或内容诊断开始，提供具体修改建议，不承诺固定播放量或销售额。": "Start with a content audit. Recommend specific changes without promising views or revenue.",
    "供应链与外贸服务": "Supplier research",
    "从合法且有凭据的供应商调研、报价对照或产品本地化开始，谨慎承担质量与物流责任。": "Compare documented supplier quotes or adapt a listing for a new market. Agree on who handles quality and shipping.",
    "边界明确的小型服务": "A small, well-defined service",
    "先完成个人演示项目，积累作品后再接资料整理、简单网页或排版任务，展示真实能力。": "Build a demo, then offer a small research, web or layout project.",
    "查看我的具体起步方案 ↗": "Read the starter plan ↗",
    "一笔美元收入怎么赚到": "From enquiry to payment",
    "找到需求": "Identify the need",
    "给出方案": "Make a proposal",
    "完成交付": "Deliver the work",
    "结算记账": "Reconcile payment",
    "看完能马上做什么": "Your first steps",
    "我推荐的八条路线": "Eight ways to start",
    "专业咨询": "Consulting",
    "AI 自动化": "AI automation",
    "设计与视频": "Design and video",
    "内容与增长": "Content and growth",
    "中国供应链": "Sourcing in China",
    "行业本地化": "Localisation",
    "数字产品": "Digital products",
    "小型 SaaS": "Micro SaaS",
    "钱怎么合法收回来": "Payment and records",
    "第一单怎么开始": "Find your first client",
    "30 天，按这个顺序开始": "Your first 30 days",
    "第一单，直接用这些资料": "Templates for your first order",
    "第一单交付清单": "Delivery checklist",
    "英文沟通模板": "Outreach messages in English",
    "美元收款材料": "Payment records",
    "官方规则与来源": "Official sources",
    "美元报价与净回款计算器": "Net payout calculator",
    "免费下载 42 页 PDF": "Download the 42-page PDF",
    "微信联系 Andy": "Contact Andy on WeChat",
    "每周时间有限，优先选择固定范围的小项目，避免需要全天响应的服务。": "Start with a small fixed scope that fits your schedule.",
    "每周时间有限，优先选择固定范围的小项目，避免需要全天响应的服务。 目前没有公开作品，先做一个明确标注为演示的项目，不能冒充客户案例。": "Start with a small fixed scope that fits your schedule. Label any self-initiated project as a demo.",
    "可考虑分阶段交付，但仍建议先验证一项真实需求。": "Try milestones after you have checked demand.",
    "可考虑分阶段交付，但仍建议先验证一项真实需求。 目前没有公开作品，先做一个明确标注为演示的项目，不能冒充客户案例。": "Try milestones after you have checked demand. Label any self-initiated project as a demo.",
    "先安排好每周固定交付时间，不要同时开始几项新业务。": "Block a regular delivery slot each week. Start with one service.",
    "先安排好每周固定交付时间，不要同时开始几项新业务。 目前没有公开作品，先做一个明确标注为演示的项目，不能冒充客户案例。": "Block a regular delivery slot each week. Start with one service. Label any self-initiated project as a demo."
};
    const original = new WeakMap();
    function lookup(s) {
      if (Object.prototype.hasOwnProperty.call(strings,s)) return strings[s];

      return s
        .replace(/^更新 (.+) 的状态$/, 'Update the stage for $1')
        .replace(/^删除记录 (.+)$/, 'Remove record for $1')
        .replace(/^(\d+ \/ \d+) 个结果$/, '$1 results')
        .replace(/^证据累计 (\d+) \/ 24；当前证据最少：(.+)。这是自评.*$/,(_,score,names)=>score+' / 24 points. Practise '+names.split('、').map(n=>strings[n]).join(' and ')+'. This is a self-assessment, not a promotion prediction.')
        .replace(/^持续年度保底税前现金：(.+)\n首年如签字费符合兑现条件：(.+)\n另有非保证浮动奖金预估：(.+)（不计入保底）$/,'Guaranteed annual gross pay $1\nFirst year with eligible signing bonus $2\nAdditional variable bonus $3')
        .replace(/^显示 (\d+) 项 · 总计 (\d+) 项$/, 'Showing $1 of $2 tasks')
        .replace(/^已完成 (\d+) \/ (\d+) 项$/, '$1 of $2 done')
        .replace(/^当前显示\s*(\d+) 项$/, '$1 shown')
        .replace(/^(\d+)项$/, '$1 tasks')
        .replace(/^第(\d+)周$/, 'Week $1')
        .replace(/^(\d+(?:\.\d+)?)个月$/, '$1 months')
        .replace(/^约 ([\d,]+) 元$/, 'About ¥$1')
        .replace(/^(\d+ \/ \d+) 天$/, '$1 days')
        .replace(/^(\d+) 薪$/, '$1 months')
        .replace(/^找到 (\d+) \/ (\d+) 部 \/ 本作品$/, '$1 of $2 titles')
        .replace(/^第(\d+)章 · (.*?) · (\d+\/\d+)$/,(_,n,x,f)=>n+' · '+(strings[x]||x)+' · '+f)
        .replace(/^S(\d+-\d+) · (定位|简历|渠道|面试|入职)$/,(_,id,x)=>'S'+id+' · '+strings[x])
        .replace(/^(?:完成：?|标记完成：?)(.*)$/, (z,k)=>strings[k]?'Mark complete — '+strings[k]:z)
        .replace(/(◈ |▥ |▤ |◎ |↗ )?(电影|电视剧|纪录片|书籍|系统思维|决策判断|情绪与自洽|职业与商业|沟通与关系|执行与成长|职业定位|向上管理|价值表达|影响力与协作|带队与晋升|边界与谈判)(?= · |$| \/ )/g, (z,icon,k)=>(icon||'')+(strings[k]||k));
    }
    window.guideTerm = s => english ? lookup(s) : s;
    function translateNode(node){
      const parent=node.parentElement;
      if(!parent || parent.closest('script,style,textarea,svg,#lead,#mast,#support,#practice-note,#manual,.notice-pop,[data-en],[contenteditable]')) return;
      if(parent.closest('#jobRows td') && !parent.matches('option,button') && !parent.hasAttribute('colspan')) return;
      if(original.has(node)){
        const [zh,en]=original.get(node);
        if(node.data===en || node.data===zh){
          const next=t(zh,en);
          if(next!==node.data)node.data=next;
          return;
        }
        original.delete(node);
      }
      if(!english || !/[\u4e00-\u9fff]/.test(node.data))return;
      const source=node.data, s=source.trim();
      const translation=lookup(s);
      if(s===translation) return;
      if(parent.tagName==='OPTION' && !parent.hasAttribute('value'))parent.value=parent.value;
      const en=source.replace(s,()=>translation);
      original.set(node,[source,en]);
      node.data=en;
    }

    // A separate tab keeps the current exercise and scroll position while reading Chinese material.
    const sourceLinks = new WeakMap();
    function setReadingLink(a) {
      if (!sourceLinks.has(a)) {
        const ref = a.getAttribute('href') || '';
        if (!/^(?!https?:|\/|#)[^?#]+\.(?:html|md|pdf)(?:#.*)?$/i.test(ref)) return;
        sourceLinks.set(a, ['href','target','rel','title'].map(name=>[name,a.getAttribute(name)]));
      }
      const saved=sourceLinks.get(a);
      if (!english) {
        for(const [name,value] of saved) {
          if (value===null) a.removeAttribute(name); else a.setAttribute(name,value);
        }
        return;
      }
      const resource = new URL(saved[0][1],location.href);
      if (["quote.html"].includes(resource.pathname.split('/').pop())) {
        resource.searchParams.set('lang','en');
        if (choices[active]) resource.searchParams.set('topic',choices[active].dataset.choice);
        a.href=resource.href;
      } else {
        a.target='_blank';
        a.relList.add('noopener');
        a.title='Original in Chinese · Close the new tab to return';
      }
    }
    function localizeReader(scope){
      if(scope.nodeType===1) {
        if(scope.matches('a[href]')) setReadingLink(scope);
        scope.querySelectorAll('a[href]').forEach(setReadingLink);
      }
      if(scope.nodeType===3) return translateNode(scope);
      if(scope.nodeType!==1 || scope.matches('script,style,textarea,svg,#lead,#mast,#support,#practice-note,#manual,[data-en]'))return;
      const nodes=document.createTreeWalker(scope,NodeFilter.SHOW_TEXT);
      while(nodes.nextNode())translateNode(nodes.currentNode);
      for (const el of [scope,...scope.querySelectorAll('[placeholder],[aria-label]')]) {
        if (el.closest('#lead,#mast,#support,#practice-note,#manual,[data-label-en]'))continue;
        for(const attr of ['placeholder','aria-label']) {
          if (!el.hasAttribute(attr)) continue;
          const key='data-original-'+attr;
          const value=el.getAttribute(key)||el.getAttribute(attr);
          const en=lookup(value);
          if(value!==en){
            el.setAttribute(key,value);
            el.setAttribute(attr,t(value,en));
          }
        }
      }
    }
    new MutationObserver(records=>{
      if(!english)return;
      for(const record of records){
        if(record.type==='characterData')translateNode(record.target);
        else record.addedNodes.forEach(localizeReader);
      }
    }).observe(document.body,{childList:true,subtree:true,characterData:true});


    function applyLanguage() {
      clearCopyFeedback();
      root.lang=t('zh-CN','en');
      document.title=t(title,"Freelancing from China · Andy");
      summary.content=t(abstract,"Quote your first USD project, find clients abroad and estimate net proceeds with an offline calculator.");
      locale.textContent=t('EN','中文');
      locale.lang=t('en','zh-CN');
      locale.setAttribute('aria-label',t('EN · Switch to English','中文 · 切换为中文'));
      all('[data-en]').forEach(el => {
        if (!el.hasAttribute('data-zh')) el.dataset.zh=el.textContent;
        el.textContent=t(el.dataset.zh,el.dataset.en);
      });
      all('[data-label-en]').forEach(el => {
        if (!el.dataset.labelZh) el.dataset.labelZh=el.getAttribute('aria-label');
        el.setAttribute('aria-label',t(el.dataset.labelZh,el.dataset.labelEn));
      });
      by('en-hint').hidden=!english;
      if (choices.length) choose(active);
      else { update(); refreshPractice(); }
      by('en-hint').textContent="Chinese originals open in a new tab. Close that tab to return to this exercise.";
      localizeReader(document.body);
    }
    locale.onclick = () => {
      english=!english;
      try { localStorage.setItem(prefs,t('zh','en')); } catch {}
      if (params.has('lang')) {
        const here=new URL(location.href);
        here.searchParams.delete('lang');
        try { history.replaceState(null,'',here); } catch {}
      }
      applyLanguage();
    };
    refreshPractice=mountPractice({
      "cases": {
        "quote": [
          [
            "英文报价邮件",
            "Quote email"
          ],
          [
            "交付内容（用英文填写）",
            "Deliverable in English"
          ],
          [
            "交期和修改范围（英文）",
            "Timing and revisions in English"
          ]
        ]
      },
      "site": "how-to-earn-usd-from-china",
      "purpose": [
        "把上面的工时和费率写进邮件",
        "Use the hours and rate above"
      ],
      "service": [
        [
          "职场人副业陪跑",
          "Side project coaching"
        ],
        [
          "想把专业经验做成服务？可了解如何界定交付范围、报价和获客方式。",
          "Explore how to scope, price and find customers for a service."
        ]
      ],
      "target": "sidehustle",
      "mode": "quote"
    });
    applyLanguage();
  };
  if (document.readyState==='loading') document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
})();
