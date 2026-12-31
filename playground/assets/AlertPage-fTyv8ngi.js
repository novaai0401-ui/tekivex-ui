import{r as e}from"./rolldown-runtime-BLXQ4ufn.js";import{E as t}from"./vendor-charts-CwZDMLnP.js";import{c as n,h as r,r as i,u as a}from"./index-BZnYqv_B.js";import{t as o}from"./DemoSection-BRMbCPVA.js";import{t as s}from"./PropTable-DbqBIscg.js";import{t as c}from"./vendor-react-Bt0ctgpV.js";var l=e(t(),1),u=c();function d({theme:e}){let[t,i]=l.useState(!1),[a,o]=l.useState(3);return l.useEffect(()=>{if(!t)return;o(3);let e=setInterval(()=>{o(t=>t<=1?(clearInterval(e),0):t-1)},1e3),n=setTimeout(()=>i(!1),3e3);return()=>{clearInterval(e),clearTimeout(n)}},[t]),u.jsxs(`div`,{style:{width:`100%`,maxWidth:480},children:[u.jsx(r,{size:`sm`,colorScheme:`success`,onClick:()=>i(!0),disabled:t,children:`Trigger success alert`}),t&&u.jsx(`div`,{style:{marginTop:12},children:u.jsxs(n,{variant:`success`,title:`Changes saved`,dismissible:!0,onDismiss:()=>i(!1),children:[`Your profile has been updated. Auto-dismissing in `,a,`s.`]})})]})}function f({theme:e}){let[t,i]=l.useState(!1);return u.jsx(`div`,{style:{width:`100%`,maxWidth:540},children:t?u.jsxs(`div`,{style:{display:`flex`,alignItems:`center`,gap:10},children:[u.jsx(`span`,{style:{fontSize:13,color:e.textMuted},children:`Banner dismissed.`}),u.jsx(r,{size:`sm`,variant:`ghost`,colorScheme:`primary`,onClick:()=>i(!1),children:`Restore`})]}):u.jsxs(n,{variant:`warning`,title:`Scheduled maintenance`,dismissible:!0,onDismiss:()=>i(!0),children:[`The platform will be unavailable on`,` `,u.jsx(`strong`,{children:`Saturday, 12 April 2026 from 02:00–04:00 UTC`}),`. Please save your work before that window.`,` `,u.jsx(`a`,{href:`#`,style:{color:`inherit`,fontWeight:600},children:`Learn more`})]})})}function p({theme:e}){let t=[`First name is required.`,`Email address is not valid.`,`Password must be at least 8 characters.`],[i,a]=l.useState(!0);return u.jsx(`div`,{style:{width:`100%`,maxWidth:480},children:i?u.jsx(n,{variant:`danger`,title:`${t.length} errors prevented submission`,dismissible:!0,onDismiss:()=>a(!1),children:u.jsx(`ul`,{style:{margin:`6px 0 0`,paddingLeft:18},children:t.map(e=>u.jsx(`li`,{style:{marginBottom:3,fontSize:13},children:e},e))})}):u.jsxs(`div`,{style:{display:`flex`,alignItems:`center`,gap:10},children:[u.jsx(`span`,{style:{fontSize:13,color:e.textMuted},children:`Alert dismissed.`}),u.jsx(r,{size:`sm`,variant:`ghost`,colorScheme:`primary`,onClick:()=>a(!0),children:`Restore`})]})})}function m({theme:e}){let t={fontFamily:`"JetBrains Mono", "Fira Code", monospace`,fontSize:12,backgroundColor:`${e.info}22`,color:e.info,padding:`1px 5px`,borderRadius:4,border:`1px solid ${e.info}30`};return u.jsx(`div`,{style:{width:`100%`,maxWidth:540},children:u.jsxs(n,{variant:`info`,title:`API rate limiting applied`,children:[`Your current plan allows`,` `,u.jsx(`strong`,{children:`1 000 requests / minute`}),`. You are at`,` `,u.jsx(a,{variant:`warning`,size:`sm`,children:`87%`}),` capacity. Upgrade to the Pro plan or throttle requests by setting`,` `,u.jsx(`code`,{style:t,children:`X-Rate-Limit-Strategy: backoff`}),` in your request headers.`,` `,u.jsx(`a`,{href:`#`,style:{color:`inherit`,fontWeight:600,textDecoration:`underline`},children:`View rate limit docs`})]})})}function h({theme:e}){let[t,i]=l.useState(new Set),a=[{id:`a1`,variant:`success`,title:`Deployment complete`,body:`v2.4.1 is live on production. Zero downtime detected.`},{id:`a2`,variant:`warning`,title:`High memory usage`,body:`Worker process is using 89% of available RAM.`},{id:`a3`,variant:`danger`,title:`Build failed`,body:`Step "lint" exited with code 1. Check the build logs.`}].filter(e=>!t.has(e.id));return u.jsx(`div`,{style:{width:`100%`,maxWidth:540,display:`flex`,flexDirection:`column`,gap:10},children:a.length===0?u.jsxs(`div`,{style:{display:`flex`,alignItems:`center`,gap:10},children:[u.jsx(`span`,{style:{fontSize:13,color:e.textMuted},children:`All alerts dismissed.`}),u.jsx(r,{size:`sm`,variant:`ghost`,colorScheme:`primary`,onClick:()=>i(new Set),children:`Reset`})]}):a.map(e=>u.jsx(n,{variant:e.variant,title:e.title,dismissible:!0,onDismiss:()=>i(t=>new Set([...t,e.id])),children:e.body},e.id))})}function g({theme:e}){let[t,i]=l.useState(!0);return u.jsx(`div`,{style:{width:`100%`,maxWidth:480},children:t?u.jsxs(n,{variant:`info`,title:`New feature available`,dismissible:!0,onDismiss:()=>i(!1),children:[`The redesigned dashboard is now available to all users.`,` `,u.jsx(`a`,{href:`#`,style:{color:`inherit`,fontWeight:600},children:`Enable it in settings`})]}):u.jsxs(`div`,{style:{display:`flex`,alignItems:`center`,gap:10},children:[u.jsx(`span`,{style:{fontSize:13,color:e.textMuted},children:`Alert dismissed.`}),u.jsx(r,{size:`sm`,variant:`ghost`,colorScheme:`primary`,onClick:()=>i(!0),children:`Show again`})]})})}function _(){return u.jsx(`div`,{style:{width:`100%`,maxWidth:480},children:u.jsx(n,{variant:`success`,title:`Release shipped!`,icon:u.jsxs(`svg`,{width:`20`,height:`20`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:2,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[u.jsx(`path`,{d:`M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z`}),u.jsx(`path`,{d:`m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z`}),u.jsx(`path`,{d:`M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0`}),u.jsx(`path`,{d:`M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5`})]}),children:`Version 3.0.0 has been deployed to all regions. Check the changelog for full release notes.`})})}function v({theme:e}){let t={maxWidth:860,margin:`0 auto`,padding:`48px 32px 80px`},r={display:`inline-block`,padding:`3px 10px`,borderRadius:9999,fontSize:11,fontWeight:700,letterSpacing:`0.04em`,backgroundColor:`${e.primary}18`,color:e.primary,border:`1px solid ${e.primary}35`,marginBottom:24},a={fontSize:`2rem`,fontWeight:800,color:e.text,margin:`0 0 12px`,letterSpacing:`-0.03em`},c={fontSize:15,color:e.textMuted,lineHeight:1.7,maxWidth:620,margin:`0 0 20px`},l={border:`none`,borderTop:`1px solid ${e.border}`,margin:`40px 0`},v={fontSize:`1.1rem`,fontWeight:700,color:e.text,margin:`0 0 16px`,letterSpacing:`-0.02em`},y={fontSize:13,color:e.textMuted,lineHeight:1.7,padding:`16px 18px`,backgroundColor:`${e.info}10`,border:`1px solid ${e.info}30`,borderRadius:10},b={fontFamily:`"JetBrains Mono", "Fira Code", monospace`,fontSize:12,backgroundColor:`${e.info}18`,color:e.info,padding:`1px 5px`,borderRadius:4};return u.jsxs(`div`,{style:t,children:[u.jsx(`span`,{style:r,children:`Component Docs`}),u.jsx(`h1`,{style:a,children:`TkxAlert`}),u.jsxs(`p`,{style:c,children:[`An inline notification component with four semantic variants — info, success, warning, and danger. Automatically applies the correct WAI-ARIA live region role (`,` `,u.jsx(`code`,{style:{...b,fontSize:13},children:`role="alert"`}),` for danger/warning,`,` `,u.jsx(`code`,{style:{...b,fontSize:13},children:`role="status"`}),` for info/success) and announces to screen readers via `,u.jsx(`code`,{style:{...b,fontSize:13},children:`aria-live`}),`.`]}),u.jsx(i,{label:`WCAG 2.1 Compliance`,badges:[{criterion:`1.4.1 Use of Color`,level:`AA`,status:`PASS`},{criterion:`1.4.3 Contrast`,level:`AA`,status:`PASS`},{criterion:`4.1.3 Status Messages`,level:`AA`,status:`PASS`}]}),u.jsx(`hr`,{style:l}),u.jsx(o,{title:`All Variants`,description:`The four semantic variants — info, success, warning, danger — each with an appropriate icon and colour treatment.`,theme:e,code:`<TkxAlert variant="info">    This is an informational message.</TkxAlert>
<TkxAlert variant="success"> Your changes have been saved successfully.</TkxAlert>
<TkxAlert variant="warning"> Your session will expire in 5 minutes.</TkxAlert>
<TkxAlert variant="danger">  Unable to delete resource. Check permissions.</TkxAlert>`,children:u.jsxs(`div`,{style:{width:`100%`,maxWidth:540,display:`flex`,flexDirection:`column`,gap:10},children:[u.jsx(n,{variant:`info`,children:`This is an informational message.`}),u.jsx(n,{variant:`success`,children:`Your changes have been saved successfully.`}),u.jsx(n,{variant:`warning`,children:`Your session will expire in 5 minutes.`}),u.jsx(n,{variant:`danger`,children:`Unable to delete resource. Check permissions.`})]})}),u.jsx(o,{title:`With Title`,description:`Pass the title prop to add a bold heading above the body content. The title is also used for the screen reader announcement.`,theme:e,code:`<TkxAlert variant="info"    title="Did you know?">       You can export data in CSV, JSON, or XML formats.</TkxAlert>
<TkxAlert variant="success" title="Payment received">     Invoice #1082 for $240.00 has been paid.</TkxAlert>
<TkxAlert variant="warning" title="Quota almost reached"> 92% of your monthly request limit used.</TkxAlert>
<TkxAlert variant="danger"  title="Authentication failed">Invalid credentials. Account locked after 3 attempts.</TkxAlert>`,children:u.jsxs(`div`,{style:{width:`100%`,maxWidth:540,display:`flex`,flexDirection:`column`,gap:10},children:[u.jsx(n,{variant:`info`,title:`Did you know?`,children:`You can export data in CSV, JSON, or XML formats.`}),u.jsx(n,{variant:`success`,title:`Payment received`,children:`Invoice #1082 for $240.00 has been paid.`}),u.jsx(n,{variant:`warning`,title:`Quota almost reached`,children:`92% of your monthly request limit used.`}),u.jsx(n,{variant:`danger`,title:`Authentication failed`,children:`Invalid credentials. Account locked after 3 attempts.`})]})}),u.jsx(o,{title:`Dismissible`,description:`Pass dismissible and onDismiss to add a close button. Visibility is controlled via useState.`,theme:e,code:`const [open, setOpen] = useState(true);

{open && (
  <TkxAlert
    variant="info"
    title="New feature available"
    dismissible
    onDismiss={() => setOpen(false)}
  >
    The redesigned dashboard is now available to all users.
  </TkxAlert>
)}`,children:u.jsx(g,{theme:e})}),u.jsx(o,{title:`Custom Icon`,description:`Replace the default variant icon with any ReactNode via the icon prop. Provide aria-hidden on the icon element to avoid duplicate announcements.`,theme:e,code:`const RocketIcon = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none"
       stroke="currentColor" strokeWidth={2} aria-hidden="true">
    <path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84..." />
    {/* ... */}
  </svg>
);

<TkxAlert variant="success" title="Release shipped!" icon={RocketIcon}>
  Version 3.0.0 has been deployed to all regions.
</TkxAlert>`,children:u.jsx(_,{})}),u.jsx(o,{title:`Alert Stack`,description:`Multiple alerts stacked vertically. Each is independently dismissible. Demonstrates layout with a list of concurrent notifications.`,theme:e,code:`const [dismissed, setDismissed] = useState<Set<string>>(new Set());
const alerts = [
  { id: 'a1', variant: 'success', title: 'Deployment complete', body: '...' },
  { id: 'a2', variant: 'warning', title: 'High memory usage', body: '...' },
  { id: 'a3', variant: 'danger',  title: 'Build failed', body: '...' },
];

{alerts
  .filter(a => !dismissed.has(a.id))
  .map(a => (
    <TkxAlert
      key={a.id}
      variant={a.variant}
      title={a.title}
      dismissible
      onDismiss={() => setDismissed(s => new Set([...s, a.id]))}
    >
      {a.body}
    </TkxAlert>
  ))}`,children:u.jsx(h,{theme:e})}),u.jsx(o,{title:`System Notification Banner`,description:`A realistic full-width maintenance banner with rich content and a dismissible close button.`,theme:e,code:`<TkxAlert
  variant="warning"
  title="Scheduled maintenance"
  dismissible
  onDismiss={() => setDismissed(true)}
>
  The platform will be unavailable on{' '}
  <strong>Saturday, 12 April 2026 from 02:00–04:00 UTC</strong>.
  <a href="#">Learn more</a>
</TkxAlert>`,children:u.jsx(f,{theme:e})}),u.jsx(o,{title:`Form Validation Summary`,description:`A danger alert listing multiple field-level validation errors. Using role=alert ensures screen readers announce the errors immediately when the alert mounts.`,theme:e,code:`<TkxAlert
  variant="danger"
  title={\`\${errors.length} errors prevented submission\`}
  dismissible
  onDismiss={() => setVisible(false)}
>
  <ul>
    {errors.map((e) => <li key={e}>{e}</li>)}
  </ul>
</TkxAlert>`,children:u.jsx(p,{theme:e})}),u.jsx(o,{title:`Success Toast Pattern`,description:`A success alert that auto-dismisses after 3 seconds using useEffect. A countdown informs the user before the alert disappears.`,theme:e,code:`const [visible, setVisible] = useState(false);

useEffect(() => {
  if (!visible) return;
  const t = setTimeout(() => setVisible(false), 3000);
  return () => clearTimeout(t);
}, [visible]);

{visible && (
  <TkxAlert variant="success" title="Changes saved" dismissible onDismiss={() => setVisible(false)}>
    Your profile has been updated. Auto-dismissing in {countdown}s.
  </TkxAlert>
)}`,children:u.jsx(d,{theme:e})}),u.jsx(o,{title:`Custom Content`,description:`The children prop accepts any ReactNode. Embed inline badges, code snippets, and links for rich notification content.`,theme:e,code:`<TkxAlert variant="info" title="API rate limiting applied">
  Your current plan allows <strong>1 000 requests / minute</strong>.
  You are at <TkxBadge variant="warning" size="sm">87%</TkxBadge> capacity.
  Set <code>X-Rate-Limit-Strategy: backoff</code> in your headers.
  <a href="#">View rate limit docs</a>
</TkxAlert>`,children:u.jsx(m,{theme:e})}),u.jsx(`hr`,{style:l}),u.jsxs(`section`,{"aria-labelledby":`props-heading`,children:[u.jsx(`h2`,{id:`props-heading`,style:v,children:`Props`}),u.jsx(s,{props:[{name:`variant`,type:`"info" | "success" | "warning" | "danger"`,required:!0,description:`Semantic variant that controls colour, icon, and ARIA role.`},{name:`children`,type:`ReactNode`,required:!0,description:`Body content of the alert. Accepts any ReactNode including rich markup.`},{name:`title`,type:`string`,description:`Optional bold heading displayed above the body. Also used as the screen reader announcement.`},{name:`dismissible`,type:`boolean`,default:`false`,description:`Renders a close button. Must be used together with onDismiss.`},{name:`onDismiss`,type:`() => void`,description:`Callback fired when the dismiss button is clicked. Required when dismissible is true.`},{name:`icon`,type:`ReactNode`,description:`Override the default variant icon. Provide aria-hidden on the element to avoid duplicate announcements.`},{name:`className`,type:`string`,description:`Additional CSS class names forwarded to the root element.`},{name:`style`,type:`CSSProperties`,description:`Inline styles forwarded to the root element.`}]})]}),u.jsx(`hr`,{style:l}),u.jsxs(`section`,{"aria-labelledby":`wcag-heading`,children:[u.jsx(`h2`,{id:`wcag-heading`,style:v,children:`Accessibility Notes`}),u.jsxs(`div`,{style:y,children:[u.jsxs(`p`,{style:{margin:`0 0 10px`},children:[u.jsx(`code`,{style:b,children:`TkxAlert`}),` selects the correct live region role automatically based on the `,u.jsx(`code`,{style:b,children:`variant`}),` prop.`]}),u.jsxs(`ul`,{style:{margin:0,paddingLeft:20},children:[u.jsxs(`li`,{style:{marginBottom:6},children:[u.jsx(`strong`,{children:`danger`}),` and `,u.jsx(`strong`,{children:`warning`}),` variants use`,` `,u.jsx(`code`,{style:b,children:`role="alert"`}),`, which maps to an`,` `,u.jsx(`code`,{style:b,children:`aria-live="assertive"`}),` region. Screen readers interrupt the current announcement to read the alert immediately.`]}),u.jsxs(`li`,{style:{marginBottom:6},children:[u.jsx(`strong`,{children:`info`}),` and `,u.jsx(`strong`,{children:`success`}),` variants use`,` `,u.jsx(`code`,{style:b,children:`role="status"`}),` (`,u.jsx(`code`,{style:b,children:`aria-live="polite"`}),`), announcing the message after the current speech queue is empty.`]}),u.jsxs(`li`,{style:{marginBottom:6},children:[`The `,u.jsx(`code`,{style:b,children:`title`}),` string is also passed to`,` `,u.jsx(`code`,{style:b,children:`useAnnounce()`}),` so it is read aloud even when the alert is rendered outside a live region boundary.`]}),u.jsx(`li`,{children:`Color is never the sole means of conveying information — each variant also carries a distinct icon shape, satisfying WCAG 1.4.1 Use of Color (Level AA).`})]})]})]})]})}export{v as AlertPage};