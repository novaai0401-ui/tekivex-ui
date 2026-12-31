import{r as e}from"./rolldown-runtime-BLXQ4ufn.js";import{E as t}from"./vendor-charts-CwZDMLnP.js";import{t as n}from"./TkxDataGrid-CGecXq3K.js";import{t as r}from"./DemoSection-BRMbCPVA.js";import{t as i}from"./PropTable-DbqBIscg.js";import{t as a}from"./vendor-react-Bt0ctgpV.js";var o=e(t(),1),s=a(),c=[{name:`onLoadMore`,type:`() => void | Promise<void>`,default:`undefined`,description:`Called when the user scrolls near the bottom (within loadMoreThreshold px). Use to fetch the next page.`},{name:`hasMore`,type:`boolean`,default:`undefined`,description:`When false the sentinel is hidden and onLoadMore is never called again.`},{name:`loadingMore`,type:`boolean`,default:`false`,description:`Shows a skeleton row at the bottom while a page fetch is in progress.`},{name:`loadMoreThreshold`,type:`number`,default:`200`,description:`Pixels from the bottom of the scroll container at which onLoadMore is triggered.`},{name:`maxHeight`,type:`number | string`,default:`undefined`,description:`Constrains the grid height and enables internal scrolling — required for infinite scroll to work.`},{name:`virtualScroll`,type:`boolean`,default:`auto`,description:`Enable virtual scrolling. Defaults to auto (enabled when data ≥ 50 rows and maxHeight is set).`},{name:`rowHeight`,type:`number`,default:`40`,description:`Row height in px used by the virtual scroll engine to calculate visible range.`}],l=[`Alice`,`Bob`,`Carol`,`David`,`Eve`,`Frank`,`Grace`,`Hank`,`Ivy`,`Jack`],u=[`Smith`,`Johnson`,`Williams`,`Brown`,`Jones`,`Garcia`,`Miller`,`Davis`,`Wilson`,`Moore`],d=[`Admin`,`Editor`,`Viewer`,`Developer`,`Manager`,`Analyst`,`Support`,`Designer`],f=[`Active`,`Inactive`,`Pending`,`Suspended`];function p(e){return e[Math.floor(Math.random()*e.length)]}function m(e,t){return Array.from({length:t},(t,n)=>{let r=e+n,i=p(l),a=p(u);return{id:r,name:`${i} ${a}`,email:function(e,t,n){return`${e.toLowerCase()}.${t.toLowerCase()}${n}@example.com`}(i,a,r),role:p(d),status:p(f),joinDate:function(){let e=new Date(2020,0,1).getTime(),t=new Date(2025,11,31).getTime();return new Date(e+Math.random()*(t-e)).toLocaleDateString(`en-US`,{year:`numeric`,month:`short`,day:`numeric`})}()}})}var h={Active:`#10b981`,Inactive:`#6b7280`,Pending:`#f59e0b`,Suspended:`#ef4444`};function g(e){return[{key:`id`,header:`ID`,width:60,sortable:!0,align:`right`},{key:`name`,header:`Name`,width:160,sortable:!0},{key:`email`,header:`Email`,width:220,sortable:!0},{key:`role`,header:`Role`,width:120,sortable:!0},{key:`status`,header:`Status`,width:110,sortable:!0,renderCell:e=>s.jsx(`span`,{style:{display:`inline-flex`,alignItems:`center`,padding:`2px 8px`,borderRadius:`9999px`,fontSize:`11px`,fontWeight:600,backgroundColor:`${h[e]??`#6b7280`}20`,color:h[e]??`#6b7280`,border:`1px solid ${h[e]??`#6b7280`}40`},children:e})},{key:`joinDate`,header:`Join Date`,width:120,sortable:!0}]}var _=300,v=25,y=800;function b({theme:e}){let t=g(e),[a,l]=o.useState(()=>m(1,50)),[u,d]=o.useState(!1),[f,p]=o.useState(!0),h=o.useCallback(()=>{u||(d(!0),setTimeout(()=>{l(e=>{let t=[...e,...m(e.length+1,v)];return t.length>=_&&p(!1),t}),d(!1)},y))},[u]),[b,x]=o.useState(()=>m(1,50)),[S,C]=o.useState(!1),[w,T]=o.useState(!0),E=o.useCallback(()=>{S||(C(!0),setTimeout(()=>{x(e=>{let t=[...e,...m(e.length+1,v)];return t.length>=_&&T(!1),t}),C(!1)},y))},[S]),D={height:`1px`,backgroundColor:e.border,margin:`48px 0`,border:`none`};return s.jsxs(`div`,{style:{maxWidth:900,margin:`0 auto`,padding:`48px 32px 80px`},children:[s.jsx(`h1`,{style:{fontSize:`2.25rem`,fontWeight:800,color:e.text,margin:`0 0 12px`,letterSpacing:`-0.03em`,lineHeight:1.15},children:`TkxDataGrid — Infinite Scroll`}),s.jsx(`p`,{style:{fontSize:`15px`,color:e.textMuted,lineHeight:`1.75`,maxWidth:`640px`,margin:`0 0 48px`},children:`Demonstrates the onLoadMore / hasMore / loadingMore props for infinite scroll pagination. The grid calls onLoadMore when the user scrolls within loadMoreThreshold pixels of the bottom. Rows accumulate up to 300 before hasMore is set to false.`}),s.jsx(r,{title:`Infinite Scroll DataGrid`,description:`Starts with 50 rows. Scroll to the bottom to trigger onLoadMore which appends 25 rows after an 800ms simulated network delay. loadingMore=true shows a skeleton row while fetching. Stops at 300 rows (hasMore=false).`,theme:e,code:`const [rows, setRows] = useState(initialRows); // 50 rows
const [loading, setLoading] = useState(false);
const [hasMore, setHasMore] = useState(true);

const handleLoadMore = () => {
  setLoading(true);
  setTimeout(() => {
    setRows(prev => {
      const next = [...prev, ...fetchNextPage(25)];
      if (next.length >= 300) setHasMore(false);
      return next;
    });
    setLoading(false);
  }, 800);
};

<TkxDataGrid
  columns={columns}
  data={rows}
  rowKey="id"
  maxHeight={500}
  stickyHeader={true}
  sortable={true}
  onLoadMore={handleLoadMore}
  hasMore={hasMore}
  loadingMore={loading}
/>`,children:s.jsxs(`div`,{style:{width:`100%`},children:[s.jsxs(`div`,{style:{display:`flex`,alignItems:`center`,gap:`12px`,marginBottom:`10px`},children:[s.jsxs(`span`,{style:{fontSize:`12px`,color:e.textMuted},children:[a.length,` rows loaded`,!f&&` — all rows loaded`,u&&` — fetching...`]}),!f&&s.jsxs(`span`,{style:{fontSize:`11px`,padding:`2px 8px`,borderRadius:`9999px`,backgroundColor:`${e.success}20`,color:e.success,border:`1px solid ${e.success}40`,fontWeight:600},children:[`All `,_,` rows loaded`]})]}),s.jsx(n,{columns:t,data:a,rowKey:`id`,maxHeight:500,stickyHeader:!0,sortable:!0,striped:!0,onLoadMore:h,hasMore:f,loadingMore:u})]})}),s.jsx(r,{title:`Virtual Scroll + Infinite Scroll`,description:`Same infinite scroll behavior but with virtualScroll=true and rowHeight=44 set explicitly. Virtual scrolling only renders visible rows in the DOM, making it efficient for thousands of items.`,theme:e,code:`<TkxDataGrid
  columns={columns}
  data={rows}
  rowKey="id"
  maxHeight={500}
  stickyHeader={true}
  sortable={true}
  virtualScroll={true}
  rowHeight={44}
  onLoadMore={handleLoadMore}
  hasMore={hasMore}
  loadingMore={loading}
/>`,children:s.jsxs(`div`,{style:{width:`100%`},children:[s.jsxs(`div`,{style:{display:`flex`,alignItems:`center`,gap:`12px`,marginBottom:`10px`},children:[s.jsxs(`span`,{style:{fontSize:`12px`,color:e.textMuted},children:[b.length,` rows loaded (virtual DOM)`,!w&&` — all rows loaded`,S&&` — fetching...`]}),s.jsx(`span`,{style:{fontSize:`11px`,padding:`2px 8px`,borderRadius:`9999px`,backgroundColor:`${e.primary}20`,color:e.primary,border:`1px solid ${e.primary}40`,fontWeight:600},children:`virtualScroll=true`})]}),s.jsx(n,{columns:t,data:b,rowKey:`id`,maxHeight:500,stickyHeader:!0,sortable:!0,striped:!0,virtualScroll:!0,rowHeight:44,onLoadMore:E,hasMore:w,loadingMore:S})]})}),s.jsx(`hr`,{style:D}),s.jsx(`h2`,{style:{fontSize:`1.25rem`,fontWeight:700,color:e.text,margin:`0 0 20px`,letterSpacing:`-0.02em`},children:`Infinite Scroll Props`}),s.jsx(i,{props:c})]})}export{b as DataGridInfinitePage};