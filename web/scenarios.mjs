import {prepare} from './model.mjs';

// Each power entry is a synthetic reading at a ten-second interval.
// A null entry deliberately leaves a gap. Times are local to each walk.
export const scenarios=[
  {id:'garage',title:'Into a parking garage',hint:'At the lower level, compare the LTE readings. Then choose the exit. Walk B reaches each landmark later, so aligning the two starts alone can hide the difference.',
   points:[['Street',10,10],['Ramp',30,40],['Lower level',50,70],['Exit',80,100]],active:2,
   walks:[
     {LTE:[-77,-79,-85,-96,-106,-113,-107,-98,-82,-79],NR:[-84,-88,-91,-104,null,null,null,-103,-88,-85],phone:[[0,'HOME'],[50,'HOME'],[80,'HOME']]},
     {LTE:[-76,-78,-80,-83,-88,-91,-94,-97,-93,-89,-80,-78],NR:[-83,-85,-87,-88,-94,-98,-99,-102,-98,-92,-87,-83],phone:[[0,'HOME'],[70,'HOME'],[100,'HOME']]}
   ]},
  {id:'handoff',title:'Changing serving cells',hint:'The outlined dots mark a different reported serving cell. Compare the corner and the bus stop. A change can happen while the phone still reports registration.',
   points:[['Library',10,10],['Corner',40,30],['Bus stop',60,60]],active:1,
   walks:[
     {LTE:[-75,-80,-88,-101,-87,-82,-83,-85,-86],switches:[40],phone:[[40,'HOME']]},
     {LTE:[-76,-81,-90,-101,-108,-111,-85,-84,-82],switches:[60],phone:[[30,'HOME'],[60,'HOME']]}
   ]},
  {id:'gap',title:'A gap in the recording',hint:'At the tunnel centre Walk A has no nearby radio reading. Check the separate phone-state record and compare it with Walk B. An empty stretch alone cannot tell you why measurements stopped.',
   points:[['Entrance',20,30],['Tunnel centre',50,60],['Daylight',80,100]],active:1,
   walks:[
     {LTE:[-81,-84,-93,-108,null,null,null,-109,-87,-82],phone:[[20,'HOME'],[50,'SEARCHING'],[80,'HOME']]},
     {LTE:[-80,-82,-86,-94,-100,-105,-110,-104,-99,-91,-84,-80],phone:[[30,'HOME'],[60,'HOME'],[100,'HOME']]}
   ]}
];
export function exampleWalk(spec){
  const events=[];
  const stamp=t=>({t:t*1000,timestamp:'Example +'+t+' s'});
  for(const type of ['LTE','NR']) (spec[type]||[]).forEach((power,index)=>{
    if(power==null)return;
    const t=index*10;
    events.push({...stamp(t),type,power,slot:'1',role:type==='LTE'?'PRIMARY_SERVING':'SECONDARY_SERVING',
      cell:String(1+(spec.switches||[]).filter(v=>v<=t).length),changed:false,csi:null});
  });
  for(const [t,state] of spec.phone||[])events.push({...stamp(t),type:'Phone',details:'Registration '+state});
  return prepare([{events}]);
}

export function nearest(events,target,type){
  let best=null,distance=Infinity;
  for(const e of events){
    if(e.type!==type || (type!=='Phone'&&!['PRIMARY_SERVING','SECONDARY_SERVING'].includes(e.role)))continue;
    const d=Math.abs(e.t-target);
    if(d<=15000 && d<distance){best=e;distance=d;}
  }
  return best;
}
