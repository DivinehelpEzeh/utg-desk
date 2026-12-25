import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validTimes} from '../src/services/deskService.js';
test('accepts a valid future half-hour appointment',()=>{const start=new Date(Date.now()+3600000),end=new Date(+start+1800000);assert.deepEqual(validTimes(start,end),{start,end});});
test('rejects past, reversed, overly long and invalid slots',()=>{const now=Date.now();for(const [a,b] of [[now-1000,now+1000],[now+10000,now+5000],[now+10000,now+6*3600000],['bad','bad']])assert.throws(()=>validTimes(a,b,now));});
