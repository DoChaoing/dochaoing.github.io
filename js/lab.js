const feed = document.querySelector('.feed');
if (feed) {
  const button = feed.querySelector('button');
  const input = feed.querySelector('input');
  button.hidden = false;
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(input.value);
      button.textContent = '已复制';
    } catch {
      input.select();
      button.textContent = '已选中，请手动复制';
    }
  });
}

// A static contour drawing, not a data plot. Draw once at 2x resolution.
const canvas = document.getElementById('signal');
if (canvas) {
  const c = canvas.getContext('2d');
  c.scale(2, 2);
  const green = alpha => `rgba(184,252,102,${alpha})`;
  const point = (u, v) => {
    const x = 318 + u * 230 + v * 89;
    const hill = (a,b,w,d) => Math.exp(-(((u-a)/w)**2 + ((v-b)/d)**2));
    const h = 142*hill(.06,-.17,.36,.43) + 79*hill(-.51,.23,.29,.39)
      + 73*hill(.62,.24,.32,.4) + 25*hill(.31,.65,.45,.27);
    const y = 216 + v*88 - u*32 - h + 4*Math.sin(10*u+6*v);
    return [x,y];
  };
  for (let x=10;x<620;x+=20) for(let y=10;y<370;y+=20) {
    c.fillStyle = green(.18);
    c.fillRect(x,y,1,1);
  }
  for (let row=-28;row<=28;row++) {
    const v = row/28;
    c.beginPath();
    for (let i=-100;i<=100;i++) c.lineTo(...point(i/100,v));
    c.strokeStyle = green(.35 + .52*Math.exp(-v*v*3));
    c.lineWidth = row%4 === 0 ? 1.6 : 1;
    c.stroke();
    // Occlude lines on the far slope.
    c.lineTo(640,380);
    c.lineTo(-20,380);
    c.fillStyle = '#0b0d0f';
    c.fill();
    for(let i=-36;i<=36;i++) {
      const u=i/36;
      const [x,y]=point(u,v);
      c.beginPath();
      c.moveTo(x,y);
      c.lineTo(...point(u,v+1/28));
      c.strokeStyle=green(.25);
      c.lineWidth=.6;
      c.stroke();
      if ((row+i)%5 === 0) {
        c.fillStyle=green(.85);
        c.fillRect(x-1,y-1,2,2);
      }
    }
  }
  for(const [u,v,dx,dy,caption] of [[.06,-.17,42,-34,'01 / TIMEOUT'],[.62,.24,7,-48,'02 / RETRY']]) {
    const [x,y]=point(u,v);
    c.beginPath();
    c.moveTo(x,y);
    c.lineTo(x+dx,y+dy);
    c.lineTo(x+dx+14,y+dy);
    c.strokeStyle=green(.7);
    c.lineWidth=1;
    c.stroke();
    c.fillStyle=green(.95);
    c.font='13px Menlo, monospace';
    c.fillText(caption,x+dx+20,y+dy+4);
    for(const r of [10,4]) {
      c.beginPath();
      c.arc(x,y,r,0,Math.PI*2);
      c.fillStyle=green(r===4?1:.25);
      c.fill();
    }
  }
}
