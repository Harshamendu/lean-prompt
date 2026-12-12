// Lean Prompt compression engine. Runs entirely in the browser: no server, no AI model.
// Exports: compress(text, level), tokens(text), diff(raw, lean).
const UNITS={zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90};
const SCALE={hundred:100,thousand:1e3,million:1e6,billion:1e9};
const NW='(?:'+Object.keys(UNITS).concat(Object.keys(SCALE)).join('|')+')';
const NUMRE=new RegExp('\\b'+NW+'(?:[\\s-]+'+NW+')*\\b','gi');
function toDigits(s){
  s=s.replace(new RegExp('\\b(hundred|thousand|million)\\s+and\\s+(?='+NW+')','gi'),'$1 ');
  return s.replace(NUMRE,m=>{
    const ws=m.toLowerCase().split(/[\s-]+/);
    if(ws.length===1&&/^(one|zero)$/.test(ws[0]))return m;
    if(ws[0] in SCALE)return m;
    let total=0,cur=0,last='';
    for(const w of ws){
      const v=UNITS[w];
      const t=w in SCALE?'s':v<10?'u':v<20?'t':'d';
      if(last&&!(last==='s'||(last==='d'&&(t==='u'||t==='s'))||((last==='u'||last==='t')&&t==='s')))return m;
      if(t==='s'){if(w==='hundred')cur=(cur||1)*100;else{total+=(cur||1)*SCALE[w];cur=0}}
      else cur+=v;
      last=t;
    }
    return String(total+cur);
  });
}
const SKIP_KNOW=/\b(let|did|do|does|if|whether|don't|didn't|you'll|to)\s+$/i;
const SKIP_KIND=/\b(what|which|this|that|the|a|any|some|every|one|same|right|wrong|those|these)\s+$/i;
const PH=[['in order to','to'],['due to the fact that','because'],['because of the fact that','because'],['at this point in time','now'],['at the moment','now'],['right now','now'],['a lot of','many'],['lots of','many'],['make sure that','ensure'],['make sure','ensure'],['is able to','can'],['are able to','can'],['for example','e.g.'],['for instance','e.g.'],['as well as','and'],['in the event that','if'],['the majority of','most'],['a number of','several'],['prior to','before'],['with regard to','about'],['with respect to','about'],['and also','and'],['as soon as possible','ASAP'],['in other words','i.e.'],['so that','so'],['each and every','every'],['first and foremost','first'],['whether or not','whether'],['at the end of the day','ultimately'],['in my opinion',''],['the following','this'],['provide a summary of','summarize'],['give me a summary of','summarize'],['write a summary of','summarize'],['give me a list of','list'],['make a list of','list'],['provide a list of','list'],['provide an explanation of','explain'],['give me an explanation of','explain'],['take a look at','review'],['have a look at','review'],['is going to','will'],['are going to','will'],['it is important that',''],['it would be great if',''],['i would like to know',''],['can you tell me',''],['in a concise manner','concisely'],['in a clear way','clearly'],['in a detailed way','in detail'],['carry out','do'],['in the following','below']];
// [regex, replacement, minimum level]  1 light · 2 balanced · 3 max
const M='\u0001';
const FW=/^(that|and|or|but|to|the|a|an|is|are|was|were|for|with|of|in|on|at|so|if|it|be|you|i|me|my|your|this|could|would|can|will)$/i;
function clean(s){
  return s.replace(/(\w*)(\s*,)?\s*((?:\u0001\s*,?\s*)+)/g,(m,prev,comma)=>prev+(comma&&prev&&!FW.test(prev)?',':'')+' ');
}
const RULES=[
  [/[^.!?]*[.!?]\s+(?:scratch|delete|strike|forget|ignore) that\b[.,!]?\s*/gi,' ',1],
  [/[^.!?,;]*[,;]?\s*\b(?:no wait|wait no|no sorry|sorry,? i mean|scratch that|actually no|or rather|i mean,? actually)\b[,.]?\s*/gi,' ',1],
  [/\b(?:um+|uh+|uhm+|erm+|er|ah+|hmm+|mm+|mhm)\b/gi,M,1],
  [/\b(?:you know|i mean|you see)\b/gi,(m,...a)=>SKIP_KNOW.test(a[a.length-1].slice(0,a[a.length-2]))?m:M,1],
  [/\b(?:basically|literally|honestly|essentially|actually)\b/gi,M,1],
  [/\b(?:kind|sort) of\b/gi,(m,...a)=>SKIP_KIND.test(a[a.length-1].slice(0,a[a.length-2]))?m:M,1],
  [/\blike(?=\s*,)/gi,M,1],
  [/\b(was|were|is|it's|just|and|so|but|that|are)\s+like\b(?!\s+(?:this|that|a|an|the|to|it|how|what|in))/gi,'$1',1],
  [/\b(?:or something(?: like that)?|or whatever|and stuff(?: like that)?|and everything|and all that)\b/gi,M,1],
  [/(^|[.!?]\s+|,\s+)(?:so|okay|ok|well|right|alright|anyway|yeah|oh|and so|and|but also)\b,?\s*/gi,'$1',1],
  [/\b(\w+)(?:,?\s+\1\b)+/gi,'$1',1],
  [/\b(?:hey|hi|hello)(?: there)?(?:,?\s*(?:claude|chatgpt|gpt|gemini|assistant))?\b/gi,M,2],
  [/(^\s*|[.!?]\s+|,\s+)(?:i was wondering if |i'm wondering if )?(?:you could|could you|can you|would you|will you)(?: please)?\s+([^.?!]+)\?/gi,'$1$2.',2],
  [/\b(?:i was wondering if you could|i'm wondering if you could|could you|can you|would you|will you|i(?:'d| would) like you to|i want you to|i need you to|please)\b/gi,M,2],
  [/\b(?:thank you|thanks)(?: so much| very much| a lot| in advance)?\b/gi,M,2],
  [/\b(?:i think|i guess|i feel like|i believe|if that makes sense|does that make sense|if possible|if you can|if you don't mind|to be honest)\b/gi,M,2],
  [/\s+for me\b/gi,'',2],
  [/\b(?:really|very|pretty much|totally|definitely|simply)\s+/gi,'',2],
  [/\bhelp me (?=\w)/gi,'',2],
  ['PHRASES',null,2],
  ['NUMBERS',null,2],
  // task reframes: same meaning, fewer words
  [/\b(summari[sz]e)\s+(?:the\s+)?(?:main|key|important|most important)\s+(?:ideas|points|takeaways|themes)(?:\s+of\s+(?:it|this))?/gi,'$1',2],
  [/\b(?:read|go through|look over|look at|review)\s+(this|these)\s+([^.,;!?]*?)\s+and\s+(summari[sz]e|translate|explain|rewrite|edit|proofread|analy[sz]e)\b/gi,(m,d,n,v)=>v+' '+d+' '+n,2],
  [/\s+(?:into|in|as)\s+(?:the\s+form\s+of\s+)?(?:concise\s+|short\s+|clear\s+)?bullet[\s-]?points?(?:\s+form)?/gi,' as bullets',2],
  [/,?\s*(?:while\s+)?(?:making sure|ensuring|ensure)\s+(?:that\s+)?(?:nothing|no)\s+(?:important|key)?\s*(?:information|points?|ideas?|details?)?\s*(?:is|are)\s+(?:left out|missed|lost|omitted)/gi,'; keep all key points',2],
  [/,?\s*without\s+(?:leaving out|missing|losing)\s+(?:anything|any)\s+important(?:\s+\w+)?/gi,'; keep all key points',2],
  [/\b(?:identify|find|spot|point out)\s+any\b/gi,'find',2],
  [/\bexplain\s+(?:what\s+is|what's|what\s+went)\s+(?:going\s+)?wrong\b/gi,'explain the issues',2],
  [/\b(?:provide|give me|write|return)\s+(?:a|the)\s+(?:corrected|fixed|revised|updated)\s+version\b/gi,'return a fixed version',2],
  [/\b(?:write|draft|compose)\s+(?:me\s+)?(?:an?\s+|the\s+)?((?:[a-z-]+,?\s+(?:and\s+)?){0,4}?)(email|message|letter|note|text|reply|post)\s+to\s+(?:my\s+|our\s+|the\s+|a\s+)?((?:[a-z-]+\s+){0,3}?)(asking\s+(?:for|about)|requesting|to\s+ask\s+(?:for|about)|about|regarding|telling\s+(?:him|her|them)|saying)\s+/gi,(m,adj,type,to,verb)=>{
    const tone=adj.split(/,|\s+and\s+|\s+/).map(w=>w.trim()).filter(Boolean).join(', ');
    const v=/for|request/i.test(verb)?'request':/about|regarding/i.test(verb)?'about':'say';
    const t=tone?tone[0].toUpperCase()+tone.slice(1)+' '+type:type[0].toUpperCase()+type.slice(1);
    return t+' to '+to.trim()+': '+v+' ';
  },3],
  [/\s*,?\s*\b(?:because|since|as)\s+(?:i|we)\s*(?:have been|'ve been|am|'m|are|'re|was|were|have|'ve)\s+/gi,'; reason: ',3],
  [/,\s+and\s+(?=\w+\s)/gi,', ',3],
  [/(reason: )(?:dealing with|struggling with|going through|having)\s+/gi,'$1',3],
  [/\ba (?:little|bit) more\b/gi,'more',2],
  [/\b(?:my|our)\s+/gi,'',3],
  [/\s+and\s+(?:determine|decide|tell me|figure out|assess|check|say)\s+(?:whether|if)\s+(it|they|this|these)\s+([^.!?]+)[.!?]?/gi,(m,pr,rest)=>': '+(/^(?:\w+s|is|has)\b/i.test(rest)?'':pr+' ')+rest+'?',3],
  [/\b(?:a|an|the)\s+/gi,'',3],
  [/\b(?:just|also|maybe|perhaps)\s+/gi,'',3],
  [/\bi (?:want|need|would like|'d like)(?: you)?(?: to)?\s+/gi,'',3],
  [/\b(?:there is|there are)\s+/gi,'',3]
];
const PHR=PH.map(([f,t])=>[new RegExp('\\b'+f.replace(/ /g,'\\s+')+'\\b','gi'),t]);
function tidy(s){
  return s.replace(/\s+/g,' ')
    .replace(/\s+([,.!?;:])/g,'$1')
    .replace(/[,;:]+(?=[.!?,;:])/g,'')
    .replace(/([.!?])(?:\s*[.!?,;:])+/g,'$1')
    .replace(/(^|[.!?])[\s,;:]+/g,'$1 ')
    .replace(/,(?=[A-Za-z])/g,', ')
    .replace(/([.!?])(?=[A-Z])/g,'$1 ')
    .replace(/\s+/g,' ').trim()
    .replace(/(^|[.!?]\s+)([a-z])/g,(m,a,b)=>a+b.toUpperCase())
    .replace(/\bi\b/g,'I')
    .replace(/^[,.;:\s]+/,'');
}
function compress(text,level){
  let s=' '+text.replace(/\s+/g,' ')+' ';
  for(const [re,to,lv] of RULES){
    if(lv>level)continue;
    if(re==='PHRASES'){for(const [r,t] of PHR)s=s.replace(r,t);continue}
    if(re==='NUMBERS'){s=toDigits(s);continue}
    s=clean(s.replace(re,to));
    if(lv===1&&String(re).includes('so|okay'))s=s.replace(re,to);
  }
  s=tidy(s);
  return s;
}
function tokens(s){
  let n=0;
  for(const w of s.match(/[A-Za-z\u00C0-\u024F]+|\d+|[^\s\w]|_/g)||[]){
    if(/^\d+$/.test(w))n+=Math.ceil(w.length/3);
    else if(/^[A-Za-z\u00C0-\u024F]+$/.test(w))n+=w.length<=7?1:Math.ceil(w.length/5);
    else n+=1;
  }
  const other=(s.match(/[^\x00-\u024F\s]/g)||[]).length;
  return n+other;
}
const norm=w=>w.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
function diff(a,b){
  const A=a.split(/\s+/).filter(Boolean),B=b.split(/\s+/).filter(Boolean);
  if(A.length*B.length>2.5e6)return null;
  const n=A.length,m=B.length,na=A.map(norm),nb=B.map(norm);
  const dp=Array.from({length:n+1},()=>new Uint16Array(m+1));
  for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)dp[i][j]=na[i]&&na[i]===nb[j]?dp[i+1][j+1]+1:Math.max(dp[i+1][j],dp[i][j+1]);
  const out=[];let i=0,j=0;
  while(i<n||j<m){
    if(i<n&&j<m&&na[i]&&na[i]===nb[j]){out.push(['k',B[j]]);i++;j++}
    else if(j>=m||(i<n&&dp[i+1][j]>=dp[i][j+1]))out.push(['c',A[i++]]);
    else out.push(['a',B[j++]]);
  }
  return out;
}
export {compress,tokens,diff,toDigits};
