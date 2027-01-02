import assert from 'node:assert/strict';
import {enterpriseMonthlyAmount} from '../lib/enterprise-plan.ts';
for (const [seats, expected] of [[1,2999],[5,2999],[6,3499],[10,5499],[20,10499],[49,24999]]) assert.equal(enterpriseMonthlyAmount(seats),expected);
for (const seats of [0,50,-1,1.5,NaN,Infinity]) assert.throws(()=>enterpriseMonthlyAmount(seats),RangeError);
console.log('Enterprise pricing and seat boundaries passed.');
