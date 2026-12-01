// Shared sizing for the three header rows that must line up across the screen:
// the desktop sidebar's business block, the main content header, and the mobile
// drawer's header. A fixed height (not min-height) plus a 1px bottom border on
// the same element — with border-box sizing — makes each exactly 96px tall, so
// their bottom borders form one continuous line. No vertical padding: content
// is centred with flex instead, so padding can't push the height around.
//
// Plain (non-"use client") module so the server layout can import the string.
export const HEADER_BAR = "box-border h-24 shrink-0 border-b border-slate-200 py-0";
