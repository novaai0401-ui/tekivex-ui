import{r as e}from"./rolldown-runtime-BLXQ4ufn.js";import{E as t}from"./vendor-charts-CwZDMLnP.js";import{c as n,d as r,f as i,h as a,s as o,t as ee,u as s}from"./index-BZnYqv_B.js";import{t as c}from"./TkxInput-C-ton0sE.js";import{t as l}from"./TkxToggle-BQ-2riIq.js";import{t as u}from"./TkxSelect-CT2xUxcK.js";import{n as d,t as f}from"./TkxRadio-CyQb92zZ.js";import{t as p}from"./TkxSlider-CrOBMmmh.js";import{t as m}from"./TkxAvatar-BOZLRFD3.js";import{a as te,i as ne,n as re,r as h,t as g}from"./TkxTabs-iWvgZv0o.js";import{t as _}from"./TkxModal-BBWdze6U.js";import{t as v}from"./DemoSection-BRMbCPVA.js";import{t as y}from"./vendor-react-Bt0ctgpV.js";var b=e(t(),1),x=y(),ie=[{value:`en`,label:`English`},{value:`es`,label:`Spanish`},{value:`fr`,label:`French`},{value:`de`,label:`German`},{value:`ja`,label:`Japanese`},{value:`zh`,label:`Chinese (Simplified)`},{value:`pt`,label:`Portuguese`},{value:`ko`,label:`Korean`}],ae=[{name:`Blue`,value:`#3b82f6`},{name:`Purple`,value:`#8b5cf6`},{name:`Pink`,value:`#ec4899`},{name:`Red`,value:`#ef4444`},{name:`Orange`,value:`#f97316`},{name:`Green`,value:`#22c55e`},{name:`Teal`,value:`#14b8a6`},{name:`Indigo`,value:`#6366f1`}],S=[{device:`Chrome on Windows`,location:`San Francisco, CA`,lastActive:`Active now`,current:!0},{device:`Safari on iPhone 15`,location:`San Francisco, CA`,lastActive:`2 hours ago`,current:!1},{device:`Firefox on MacBook Pro`,location:`New York, NY`,lastActive:`3 days ago`,current:!1},{device:`Chrome on Linux`,location:`Austin, TX`,lastActive:`1 week ago`,current:!1}];function C({theme:e}){let t=ee(),[y,C]=b.useState(`Alex Morrison`),[w,T]=b.useState(`alex.morrison@tekivex.io`),[E,D]=b.useState(`amorrison`),[O,k]=b.useState(`+1 (415) 555-0192`),[A,j]=b.useState(`Senior Platform Engineer with 8+ years of experience building distributed systems. Passionate about developer tooling and observability.`),[M,N]=b.useState(!0),[P,F]=b.useState(!0),[I,L]=b.useState(!1),[R,z]=b.useState(!0),[B,V]=b.useState(!1),[H,U]=b.useState(!0),[W,oe]=b.useState(``),[G,K]=b.useState(``),[q,se]=b.useState(``),[J,ce]=b.useState(!0),[le,Y]=b.useState(!1),[ue,de]=b.useState(`system`),[X,et]=b.useState(16),[tt,nt]=b.useState(`en`),[Z,Q]=b.useState(`#3b82f6`),[rt,it]=b.useState(0),$={page:{maxWidth:960,margin:`0 auto`,padding:t.isMobile?`20px 12px 48px`:`32px 24px 64px`},header:{marginBottom:t.isMobile?20:32},breadcrumb:{display:`flex`,alignItems:`center`,gap:6,fontSize:13,color:e.textMuted,marginBottom:8},breadcrumbSep:{color:e.border},title:{fontSize:t.isMobile?24:32,fontWeight:700,color:e.text,margin:0,letterSpacing:`-0.02em`},subtitle:{fontSize:14,color:e.textMuted,marginTop:4},formGrid:{display:`grid`,gridTemplateColumns:t.isMobile?`1fr`:`1fr 1fr`,gap:16},fullWidth:{gridColumn:t.isMobile?void 0:`1 / -1`},sectionLabel:{fontSize:15,fontWeight:600,color:e.text,margin:`0 0 4px 0`},sectionSub:{fontSize:12,color:e.textMuted,margin:0},toggleRow:{display:`flex`,justifyContent:`space-between`,alignItems:`center`,padding:t.isMobile?`14px 12px`:`16px 20px`,background:e.surface,border:`1px solid ${e.border}`,borderRadius:10},toggleLabel:{fontSize:14,fontWeight:600,color:e.text},toggleDesc:{fontSize:12,color:e.textMuted,marginTop:2},sessionRow:{display:`flex`,justifyContent:`space-between`,alignItems:`center`,padding:`14px 0`},sessionDevice:{fontSize:14,fontWeight:600,color:e.text},sessionMeta:{fontSize:12,color:e.textMuted,marginTop:2},colorCircle:{width:32,height:32,borderRadius:`50%`,cursor:`pointer`,transition:`transform 0.15s, box-shadow 0.15s`,border:`2px solid transparent`,flexShrink:0},colorCircleActive:{transform:`scale(1.15)`,boxShadow:`0 0 0 3px `+e.primary+`40`},buttonRow:{display:`flex`,gap:12,justifyContent:`flex-end`,paddingTop:8},dangerZone:{border:`1px solid ${e.danger??`#ef4444`}40`,borderRadius:12,padding:t.isMobile?16:24,background:(e.danger??`#ef4444`)+`08`},dangerTitle:{fontSize:16,fontWeight:700,color:e.danger??`#ef4444`,margin:`0 0 4px`},dangerDesc:{fontSize:13,color:e.textMuted,margin:`0 0 16px`},demoArea:{marginTop:48},demoHeading:{fontSize:t.isMobile?20:24,fontWeight:700,color:e.text,marginBottom:8},demoSub:{fontSize:14,color:e.textMuted,marginBottom:24}},at=[{label:`Email Notifications`,desc:`Receive emails for important updates and activity`,checked:M,onChange:N},{label:`Push Notifications`,desc:`Get push alerts on your browser and mobile devices`,checked:P,onChange:F},{label:`SMS Alerts`,desc:`Receive text messages for critical events`,checked:I,onChange:L},{label:`Weekly Digest`,desc:`Summary of activity delivered every Monday`,checked:R,onChange:z},{label:`Marketing Emails`,desc:`Product updates, tips, and promotional content`,checked:B,onChange:V},{label:`Security Alerts`,desc:`Notifications for login attempts and password changes`,checked:H,onChange:U}];return x.jsxs(`div`,{style:$.page,children:[x.jsxs(`div`,{style:$.header,children:[x.jsxs(`div`,{style:$.breadcrumb,children:[x.jsx(`span`,{children:`Admin`}),x.jsx(`span`,{style:$.breadcrumbSep,children:`/`}),x.jsx(`span`,{children:`Account`}),x.jsx(`span`,{style:$.breadcrumbSep,children:`/`}),x.jsx(`span`,{style:{color:e.text,fontWeight:500},children:`Settings`})]}),x.jsx(`h1`,{style:$.title,children:`Settings`}),x.jsx(`p`,{style:$.subtitle,children:`Manage your account preferences, security, and appearance`})]}),x.jsx(r,{style:{marginBottom:24},children:x.jsx(i,{children:x.jsxs(te,{activeIndex:rt,onChange:it,children:[x.jsxs(re,{children:[x.jsx(g,{children:`Profile`}),x.jsx(g,{children:`Notifications`}),x.jsx(g,{children:`Security`}),x.jsx(g,{children:`Appearance`})]}),x.jsxs(ne,{children:[x.jsx(h,{children:x.jsxs(`div`,{style:{paddingTop:16},children:[x.jsxs(`div`,{style:{display:`flex`,alignItems:`center`,gap:20,marginBottom:28},children:[x.jsx(m,{size:`xl`,alt:`Alex Morrison`,initials:`AM`,style:{flexShrink:0}}),x.jsxs(`div`,{children:[x.jsx(`div`,{style:{fontSize:18,fontWeight:700,color:e.text},children:`Alex Morrison`}),x.jsx(`div`,{style:{fontSize:13,color:e.textMuted,marginTop:2},children:`Senior Platform Engineer`}),x.jsx(a,{variant:`outline`,size:`sm`,style:{marginTop:10},children:`Change Avatar`})]})]}),x.jsx(o,{}),x.jsxs(`div`,{style:{...$.formGrid,marginTop:20},children:[x.jsx(c,{label:`Full Name`,value:y,onChange:e=>C(e.target.value),placeholder:`Enter your full name`}),x.jsx(c,{label:`Email Address`,value:w,onChange:e=>T(e.target.value),type:`email`,placeholder:`you@example.com`}),x.jsx(c,{label:`Username`,value:E,onChange:e=>D(e.target.value),placeholder:`username`}),x.jsx(c,{label:`Phone Number`,value:O,onChange:e=>k(e.target.value),placeholder:`+1 (555) 000-0000`})]}),x.jsx(`div`,{style:{marginTop:16},children:x.jsx(c,{label:`Bio`,value:A,onChange:e=>j(e.target.value),placeholder:`Tell us about yourself...`})}),x.jsxs(`div`,{style:$.buttonRow,children:[x.jsx(a,{variant:`outline`,size:`sm`,children:`Cancel`}),x.jsx(a,{variant:`primary`,size:`sm`,children:`Save Changes`})]})]})}),x.jsx(h,{children:x.jsxs(`div`,{style:{paddingTop:16,display:`flex`,flexDirection:`column`,gap:12},children:[x.jsx(n,{variant:`info`,title:`Notification Preferences`,children:`These settings control how and when you receive notifications. Security alerts cannot be fully disabled for admin accounts.`}),at.map((e,t)=>x.jsxs(`div`,{style:$.toggleRow,children:[x.jsxs(`div`,{children:[x.jsx(`div`,{style:$.toggleLabel,children:e.label}),x.jsx(`div`,{style:$.toggleDesc,children:e.desc})]}),x.jsx(l,{checked:e.checked,onChange:e.onChange})]},t)),x.jsx(`div`,{style:$.buttonRow,children:x.jsx(a,{variant:`primary`,size:`sm`,children:`Save Preferences`})})]})}),x.jsx(h,{children:x.jsxs(`div`,{style:{paddingTop:16},children:[x.jsxs(`div`,{style:{marginBottom:28},children:[x.jsx(`p`,{style:$.sectionLabel,children:`Change Password`}),x.jsx(`p`,{style:$.sectionSub,children:`Ensure your new password is at least 12 characters with mixed case, numbers, and symbols`}),x.jsxs(`div`,{style:{...$.formGrid,marginTop:16},children:[x.jsx(c,{label:`Current Password`,type:`password`,value:W,onChange:e=>oe(e.target.value),placeholder:`Enter current password`}),x.jsx(`div`,{}),x.jsx(c,{label:`New Password`,type:`password`,value:G,onChange:e=>K(e.target.value),placeholder:`Enter new password`}),x.jsx(c,{label:`Confirm New Password`,type:`password`,value:q,onChange:e=>se(e.target.value),placeholder:`Re-enter new password`,error:q&&q!==G?`Passwords do not match`:void 0})]}),x.jsx(`div`,{style:$.buttonRow,children:x.jsx(a,{variant:`primary`,size:`sm`,children:`Update Password`})})]}),x.jsx(o,{}),x.jsx(`div`,{style:{margin:`24px 0`},children:x.jsxs(`div`,{style:$.toggleRow,children:[x.jsxs(`div`,{children:[x.jsx(`div`,{style:$.toggleLabel,children:`Two-Factor Authentication`}),x.jsx(`div`,{style:$.toggleDesc,children:`Add an extra layer of security to your account with TOTP or hardware keys`})]}),x.jsxs(`div`,{style:{display:`flex`,alignItems:`center`,gap:12},children:[J&&x.jsx(s,{variant:`success`,children:`Enabled`}),x.jsx(l,{checked:J,onChange:ce})]})]})}),x.jsx(o,{}),x.jsxs(`div`,{style:{margin:`24px 0`},children:[x.jsx(`p`,{style:$.sectionLabel,children:`Active Sessions`}),x.jsx(`p`,{style:{...$.sectionSub,marginBottom:12},children:`Manage devices where your account is currently signed in`}),S.map((e,t)=>x.jsxs(`div`,{children:[x.jsxs(`div`,{style:$.sessionRow,children:[x.jsxs(`div`,{children:[x.jsxs(`div`,{style:$.sessionDevice,children:[e.device,e.current&&x.jsx(s,{variant:`primary`,style:{marginLeft:8,fontSize:10},children:`This device`})]}),x.jsxs(`div`,{style:$.sessionMeta,children:[e.location,` · `,e.lastActive]})]}),!e.current&&x.jsx(a,{variant:`outline`,size:`sm`,children:`Revoke`})]}),t<S.length-1&&x.jsx(o,{})]},t))]}),x.jsx(o,{}),x.jsx(`div`,{style:{marginTop:24},children:x.jsxs(`div`,{style:$.dangerZone,children:[x.jsx(`p`,{style:$.dangerTitle,children:`Danger Zone`}),x.jsx(`p`,{style:$.dangerDesc,children:`Permanently delete your account and all associated data. This action is irreversible and cannot be undone.`}),x.jsx(a,{variant:`danger`,size:`sm`,onClick:()=>Y(!0),children:`Delete Account`})]})}),x.jsx(_,{isOpen:le,onClose:()=>Y(!1),children:x.jsxs(`div`,{style:{padding:24},children:[x.jsx(`h3`,{style:{margin:`0 0 8px`,fontSize:18,fontWeight:700,color:e.danger??`#ef4444`},children:`Confirm Account Deletion`}),x.jsx(`p`,{style:{fontSize:14,color:e.textMuted,marginBottom:20},children:`This will permanently delete your account, including all projects, data, and settings. You will not be able to recover your account.`}),x.jsxs(`div`,{style:{display:`flex`,gap:12,justifyContent:`flex-end`},children:[x.jsx(a,{variant:`outline`,size:`sm`,onClick:()=>Y(!1),children:`Cancel`}),x.jsx(a,{variant:`danger`,size:`sm`,onClick:()=>Y(!1),children:`Yes, Delete My Account`})]})]})})]})}),x.jsx(h,{children:x.jsxs(`div`,{style:{paddingTop:16},children:[x.jsxs(`div`,{style:{marginBottom:28},children:[x.jsx(`p`,{style:$.sectionLabel,children:`Theme`}),x.jsx(`p`,{style:{...$.sectionSub,marginBottom:16},children:`Choose how the interface looks to you`}),x.jsxs(d,{label:`Theme Mode`,value:ue,onChange:de,children:[x.jsx(f,{value:`light`,children:`Light`}),x.jsx(f,{value:`dark`,children:`Dark`}),x.jsx(f,{value:`system`,children:`System`})]})]}),x.jsx(o,{}),x.jsxs(`div`,{style:{margin:`24px 0`},children:[x.jsx(`p`,{style:$.sectionLabel,children:`Font Size`}),x.jsx(`p`,{style:{...$.sectionSub,marginBottom:16},children:`Adjust the base font size across the application`}),x.jsx(p,{label:`${X}px`,value:X,onChange:e=>et(e),min:12,max:24,showValue:!0})]}),x.jsx(o,{}),x.jsxs(`div`,{style:{margin:`24px 0`,maxWidth:t.isMobile?`100%`:360},children:[x.jsx(`p`,{style:$.sectionLabel,children:`Language`}),x.jsx(`p`,{style:{...$.sectionSub,marginBottom:16},children:`Select your preferred display language`}),x.jsx(u,{label:`Display Language`,options:ie,value:tt,onChange:e=>nt(e)})]}),x.jsx(o,{}),x.jsxs(`div`,{style:{margin:`24px 0`},children:[x.jsx(`p`,{style:$.sectionLabel,children:`Accent Color`}),x.jsx(`p`,{style:{...$.sectionSub,marginBottom:16},children:`Choose a primary accent color for buttons and interactive elements`}),x.jsx(`div`,{style:{display:`flex`,gap:12,flexWrap:`wrap`},children:ae.map(e=>x.jsx(`div`,{title:e.name,onClick:()=>Q(e.value),style:{...$.colorCircle,background:e.value,borderColor:Z===e.value?e.value:`transparent`,...Z===e.value?$.colorCircleActive:{}}},e.value))})]}),x.jsxs(`div`,{style:$.buttonRow,children:[x.jsx(a,{variant:`outline`,size:`sm`,children:`Reset to Defaults`}),x.jsx(a,{variant:`primary`,size:`sm`,children:`Save Appearance`})]})]})})]})]})})}),x.jsxs(`div`,{style:$.demoArea,children:[x.jsx(`h2`,{style:$.demoHeading,children:`Build Your Own`}),x.jsx(`p`,{style:$.demoSub,children:`Copy these patterns to create settings interfaces in your own applications.`}),x.jsx(v,{title:`Settings Toggle Row`,description:`Create a settings option with label, description, and toggle. This pattern works well for boolean preferences like notification settings.`,code:`<div style={{
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  padding: '16px 20px',
  border: '1px solid var(--border)',
  borderRadius: 10,
  background: 'var(--surface)',
}}>
  <div>
    <div style={{ fontWeight: 600, fontSize: 14 }}>Email Notifications</div>
    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
      Receive emails for important updates
    </div>
  </div>
  <TkxToggle checked={enabled} onChange={setEnabled} />
</div>`,theme:e,children:x.jsxs(`div`,{style:{display:`flex`,justifyContent:`space-between`,alignItems:`center`,padding:`16px 20px`,border:`1px solid ${e.border}`,borderRadius:10,background:e.surface},children:[x.jsxs(`div`,{children:[x.jsx(`div`,{style:{fontWeight:600,fontSize:14,color:e.text},children:`Email Notifications`}),x.jsx(`div`,{style:{fontSize:12,color:e.textMuted,marginTop:2},children:`Receive emails for important updates`})]}),x.jsx(l,{checked:M,onChange:N})]})}),x.jsx(v,{title:`Form Group`,description:`Compose TkxInput and TkxSelect in a responsive grid to build settings forms. Use a 2-column layout on desktop that collapses to a single column on mobile.`,code:`<div style={{
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
  gap: 16,
}}>
  <TkxInput
    label="Display Name"
    value={name}
    onChange={e => setName(e.target.value)}
    placeholder="Enter your name"
  />
  <TkxSelect
    label="Timezone"
    options={[
      { value: 'utc', label: 'UTC' },
      { value: 'est', label: 'Eastern (EST)' },
      { value: 'pst', label: 'Pacific (PST)' },
      { value: 'cet', label: 'Central European (CET)' },
    ]}
    value={timezone}
    onChange={setTimezone}
  />
  <TkxInput
    label="Email"
    type="email"
    value={email}
    onChange={e => setEmail(e.target.value)}
    placeholder="you@example.com"
  />
  <TkxSelect
    label="Role"
    options={[
      { value: 'admin', label: 'Administrator' },
      { value: 'editor', label: 'Editor' },
      { value: 'viewer', label: 'Viewer' },
    ]}
    value={role}
    onChange={setRole}
  />
</div>`,theme:e,children:x.jsxs(`div`,{style:{display:`grid`,gridTemplateColumns:t.isMobile?`1fr`:`1fr 1fr`,gap:16},children:[x.jsx(c,{label:`Display Name`,value:y,onChange:e=>C(e.target.value),placeholder:`Enter your name`}),x.jsx(u,{label:`Timezone`,options:[{value:`utc`,label:`UTC`},{value:`est`,label:`Eastern (EST)`},{value:`pst`,label:`Pacific (PST)`},{value:`cet`,label:`Central European (CET)`}],value:`utc`,onChange:()=>{}}),x.jsx(c,{label:`Email`,type:`email`,value:w,onChange:e=>T(e.target.value),placeholder:`you@example.com`}),x.jsx(u,{label:`Role`,options:[{value:`admin`,label:`Administrator`},{value:`editor`,label:`Editor`},{value:`viewer`,label:`Viewer`}],value:`admin`,onChange:()=>{}})]})}),x.jsx(v,{title:`Danger Zone`,description:`Use a visually distinct danger area with confirmation modal for destructive actions. The red-tinted border and background signal irreversibility to the user.`,code:`const [open, setOpen] = useState(false);

<TkxCard>
  <TkxCardBody>
    <div style={{
      border: '1px solid rgba(239, 68, 68, 0.25)',
      borderRadius: 12,
      padding: 24,
      background: 'rgba(239, 68, 68, 0.03)',
    }}>
      <p style={{ fontSize: 16, fontWeight: 700, color: '#ef4444' }}>
        Danger Zone
      </p>
      <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>
        This action is permanent and cannot be reversed.
      </p>
      <TkxButton variant="danger" size="sm" onClick={() => setOpen(true)}>
        Delete Account
      </TkxButton>
    </div>
  </TkxCardBody>
</TkxCard>

<TkxModal isOpen={open} onClose={() => setOpen(false)}>
  <div style={{ padding: 24 }}>
    <h3>Confirm Deletion</h3>
    <p>Are you sure? This cannot be undone.</p>
    <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
      <TkxButton variant="outline" onClick={() => setOpen(false)}>
        Cancel
      </TkxButton>
      <TkxButton variant="danger" onClick={() => setOpen(false)}>
        Confirm Delete
      </TkxButton>
    </div>
  </div>
</TkxModal>`,theme:e,children:x.jsx(r,{children:x.jsx(i,{children:x.jsxs(`div`,{style:{border:`1px solid ${e.danger??`#ef4444`}40`,borderRadius:12,padding:t.isMobile?16:24,background:(e.danger??`#ef4444`)+`08`},children:[x.jsx(`p`,{style:{fontSize:16,fontWeight:700,color:e.danger??`#ef4444`,margin:`0 0 4px`},children:`Danger Zone`}),x.jsx(`p`,{style:{fontSize:13,color:e.textMuted,margin:`0 0 16px`},children:`This action is permanent and cannot be reversed.`}),x.jsx(a,{variant:`danger`,size:`sm`,onClick:()=>Y(!0),children:`Delete Account`})]})})})})]})]})}export{C as AdminSettingsTemplate};