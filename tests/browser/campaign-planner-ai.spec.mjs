import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { alice } from "../platform-fixture.mjs";
import { startMerchantFixture } from "../brand-workspace-fixture.mjs";

test("AI rewrites require confirmation and a retry reuses the same metered plan",async({request})=>{
  const fixture=await startMerchantFixture({mockProviders:true,mockCopy:true});
  try{
    await request.post(fixture.origin+"/auth/login",{form:{email:fixture.email,password:fixture.password,next:"/brands/dashboard"},maxRedirects:0});
    const workspace=(await (await request.post(fixture.origin+"/api/brands/workspace",{data:{action:"create",name:"AI studio"}})).json()).id;
    const order=randomUUID(), product=randomUUID(), key=randomUUID();
    await fixture.db.query("insert into brand_products(id,workspace_id,name) values($1,$2,'Trench coat')",[product,workspace]);
    await fixture.db.query("insert into brand_checkout_orders(id,owner_id,workspace_id,request_key,plan,price_id,list_cents,generation,research,workspace_limit) values($1,$2,$3,gen_random_uuid(),'pro','price_fixture',29900,350,500,3)",[order,alice,workspace]);
    await fixture.db.query("select brand_confirm_payment($1,$2,$3,'cus_fixture',29900,$4)",[order,"cs_"+order,"pi_"+order,new Date().toISOString()]);
    const ad=randomUUID(),seenAt=new Date().toISOString();
    await fixture.db.query("insert into brand_ad_references(id,workspace_id,external_id,platform,ad,saved,retrieved_at) values($1,$2,'135','meta',$3,true,now())",[ad,workspace,JSON.stringify({id:"135",platform:"meta",format:"IMAGE",retrieved:seenAt,source:"https://www.facebook.com/ads/library/?id=135",placements:[],copy:"A closer look."})]);
    const command={action:"enhance",requestKey:key,workspace,campaign:randomUUID(),inputs:{product,name:"Trench launch",country:"US",language:"English",objective:"Product sales",
      platforms:["Instagram"],audience:"Boutique buyers",offer:"",budget:"",style:"Use muted light. Reference /api/brands/assets?workspace="+workspace+" and https://private.example.test/studio.jpg",research:null,reference:ad,keyword:""},
      quantities:{photos:1,ads:1,carousels:0,videos:0,headlines:3,captions:2}};
    const url=fixture.origin+"/api/brands/planner";
    expect((await request.post(url,{data:command})).status()).toBe(400);
    const first=await request.post(url,{data:{...command,confirmCredits:1}});
    expect(first.ok(),await first.text()).toBe(true);
    const creative=(await first.json()).creative;
    expect(creative.concept).toBe("Fixture campaign concept for Trench coat");
    const retry=await request.post(url,{data:{...command,confirmCredits:1}});
    expect((await retry.json()).creative).toEqual(creative);
    const result=await fixture.db.query("select state,credits from brand_jobs where workspace_id=$1 and operation='planner.creative'",[workspace]);
    expect(result.rows).toEqual([{state:"completed",credits:1}]);
    const spent=await fixture.db.query("select sum(l.delta)::int as delta from brand_credit_ledger l join brand_jobs j on j.id=l.job_id where j.workspace_id=$1 and j.operation='planner.creative' and l.kind='research'",[workspace]);
    expect(spent.rows[0].delta).toBe(-1);
    expect(fixture.errors).toEqual([]);
  }finally{await fixture.close();}
});
