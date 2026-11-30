export function draw(canvas, id) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0,0,32,32);
  const rect = (color,x,y,w,h) => { ctx.fillStyle=color; ctx.fillRect(x,y,w,h); };
  rect('#251b35',5,27,22,2);
  if (id === 'tea') {
    rect('#f7dcbb',7,8,15,2); rect('#f7dcbb',8,10,13,15);
    rect('#b94d41',10,14,9,9); rect('#f7dcbb',21,12,5,8);
    rect('#382742',22,14,2,4); rect('#f7dcbb',6,25,18,2);
    rect('#fff2da',12,3,2,3); rect('#fff2da',17,1,2,4);
  } else if (id === 'coffee') {
    rect('#e4c3ff',10,4,12,2); rect('#945fbd',8,6,16,19);
    rect('#dab0ff',10,9,12,11); rect('#3e2856',13,11,6,7);
    rect('#e4c3ff',10,25,12,2); rect('#fff1cd',15,13,2,3);
  } else if (id === 'cart') {
    rect('#9be7f1',3,7,6,2); rect('#9be7f1',8,9,3,12);
    rect('#9be7f1',11,11,17,2); rect('#508baf',11,13,15,6);
    rect('#9be7f1',10,19,15,3); rect('#9be7f1',12,24,4,4);
    rect('#9be7f1',21,24,4,4); rect('#ffd589',15,7,5,6);
  } else {
    rect('#85bb73',6,25,7,3); rect('#85bb73',19,25,7,3);
    rect('#a6d484',7,12,18,13); rect('#baf582',7,8,18,13);
    rect('#baf582',9,5,14,4); rect('#d5ffa3',6,11,2,9);
    rect('#261c35',11,13,2,3); rect('#261c35',19,13,2,3);
    rect('#5c864b',14,18,4,2); rect('#ffbb97',8,17,3,2);
    rect('#ffbb97',21,17,3,2); rect('#a6d484',4,17,3,5);
    rect('#a6d484',25,17,3,5);
  }
}

