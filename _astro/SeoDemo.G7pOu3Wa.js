import{bn as e,t,un as n}from"./Preview.DP7ZsEnZ.js";var r=e(),i={title:`Acme Dashboard — Reports`,description:`Monthly usage reports for your Acme workspace.`,canonical:`https://app.example.com/reports`,image:`https://app.example.com/og/reports.png`,twitterSite:`@acme`,ogType:`website`,locale:`en_US`},a=n.softwareApplication({name:`Acme Dashboard`,description:`Usage analytics for Acme workspaces.`,url:`https://app.example.com`,version:`2.1.0`}),o=`document.title = ${JSON.stringify(i.title)}

<meta name="description" content="${i.description}">
<meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large">

<meta property="og:title" content="${i.title}">
<meta property="og:description" content="${i.description}">
<meta property="og:type" content="${i.ogType}">
<meta property="og:url" content="${i.canonical}">
<meta property="og:image" content="${i.image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="${i.locale}">

<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${i.title}">
<meta name="twitter:description" content="${i.description}">
<meta name="twitter:image" content="${i.image}">
<meta name="twitter:site" content="${i.twitterSite}">

<link rel="canonical" href="${i.canonical}">

<script type="application/ld+json">
${JSON.stringify(a,null,2)}
<\/script>`,s={fontSize:12,color:`var(--sl-color-gray-2, #4b5563)`,background:`var(--sl-color-gray-6, rgba(127,127,127,0.08))`,padding:12,borderRadius:6,overflow:`auto`,lineHeight:1.6,margin:0};function c(){return r.jsx(t,{label:`Static illustration — this panel does NOT modify this page's head`,style:{flexDirection:`column`,alignItems:`stretch`},children:r.jsxs(`div`,{style:{width:`100%`,display:`flex`,flexDirection:`column`,gap:12},children:[r.jsxs(`div`,{children:[r.jsx(`div`,{style:{fontSize:12,fontWeight:600,marginBottom:6},children:`Props passed to <TkxSEO />`}),r.jsx(`pre`,{style:s,children:JSON.stringify(i,null,2)})]}),r.jsxs(`div`,{children:[r.jsx(`div`,{style:{fontSize:12,fontWeight:600,marginBottom:6},children:`Tags TkxSEO writes into document.head (data-tkx-seo flagged; JSON-LD via the real seoSchema helper)`}),r.jsx(`pre`,{style:s,children:o})]})]})})}export{c as SeoTagPreview};