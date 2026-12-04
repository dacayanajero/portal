"use strict";
(function(root){
  const normalize=v=>String(v??"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/gradeslips?/g,"grade slip").replace(/regiform|regi form|reg form/g,"registration form").replace(/[^a-z0-9]+/g," ").replace(/\bcoe\b/g,"certificate of enrollment").replace(/\btor\b/g,"transcript of records").replace(/\b(?:magkano|bayad|fees|price|cost)\b/g,"fee").replace(/\b(?:kailangan|requirements|dalhin)\b/g,"requirement").replace(/\b(?:paano|papaano)\b/g,"how").replace(/\b(?:kumuha|makakuha|kuha)\b/g,"request").trim().replace(/\s+/g," ");
  const stop=new Set("how can do does i my the a an what is to in of for and where get me with po ba ang ng sa ko ako yung paano pwede puwede mag".split(" "));
  const tokens=q=>new Set(normalize(q).split(" ").filter(t=>t&&!stop.has(t)));
  const phrase=(q,p)=>p&&(" "+q+" ").includes(" "+p+" ");
  function match(entries,question,{service=null,publishedOnly=false,accept=null}={}){
    const q=normalize(question);if(!q||q.length>1000)return null;
    const qt=tokens(q);
    const ranked=entries.filter(e=>(!publishedOnly||!String(e.publisher).startsWith("Built-in"))&&(!service||!e.relatedService||e.relatedService===service)&&(!accept||accept(e))).map(e=>{
      const title=normalize(e.question),tt=tokens(title);
      const common=[...qt].filter(t=>tt.has(t)).length;
      const hits=(e.keywords||[]).map(normalize).filter(k=>phrase(q,k)&&tokens(k).size>=2);
      const coverage=common/Math.max(1,qt.size),precision=common/Math.max(1,tt.size);
      let score=q===title?100:hits.length?Math.min(95,66+Math.max(...hits.map(k=>tokens(k).size))*5+coverage*12):common>=2&&coverage>=.55&&precision>=.45?50+coverage*22+precision*15:0;
      if(score&&service&&e.relatedService===service)score+=3;
      return {entry:e,score};
    }).filter(x=>x.score>=75).sort((a,b)=>b.score-a.score);
    return ranked.length&&(!ranked[1]||ranked[0].score-ranked[1].score>=7)?ranked[0].entry:null;
  }
  const api=Object.freeze({normalize,match});if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.PortalFAQRanker=api;
})(typeof window!=="undefined"?window:globalThis);
