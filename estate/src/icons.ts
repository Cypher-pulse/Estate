const paths:Record<string,string>={
tower:'M3 21h18 M5 20V9l7-5v16m0-11 7 3v8 M8 11v2m0 2v2m7-4v4',
flag:'M5 21V3m1 1c4-4 8 4 14 0v9c-6 4-10-4-14 0',
chest:'M3 12V9a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v3H3zm1 0v7h16v-7m-10 0v3h4v-3',
anchor:'M12 7v14M5 12H2c1 5 4 8 10 9 6-1 9-4 10-9h-3M9 9h6 M14 4a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
train:'M6 15V5q0-2 6-2t6 2v10q0 2-2 2H8q-2 0-2-2zm0-5h12M9 18l-3 3m9-3 3 3M9 14h1m4 0h1',
gate:'M3 21V4h18v17M7 6v13m5-13v13m5-13v13M3 11h18',
bolt:'m14 2-9 12h6l-1 8 9-13h-6z',hammer:'m5 8 6-6 6 6-6 6z m9 3 7 7m-18 3h11',
plane:'m12 2 2 7 7 5v2l-8-2v5l2 2-3-1-3 1 2-2v-5l-8 2v-2l7-5z',
book:'M3 4h6q3 0 3 2 0-2 3-2h6v15h-6q-3 0-3 2 0-2-3-2H3zm9 2v15',
clock:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0m-10-6v6l4 2'
}
export function icon(name:string){return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><path d="'+paths[name]+'"/></svg>'}
