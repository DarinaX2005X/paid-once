import {mountPaidOnce} from '/sdk/index.js'

const plate = document.querySelector('#plate')
const image = plate.querySelector('img')
const client = mountPaidOnce(document.querySelector('#desk'),{
  sku:'north-inlet-25k', title:'North Inlet · Sheet 07', mode:'sandbox',
  walletOrigin:'http://127.0.0.5:17462', watchSession:true,
  checkoutLabel:'Buy map', description:'0.0022 TAZ · Sandbox only. No real payment.',
  onChange(state) {
    if (state.phase!=='granted') {
      plate.hidden=true
      image.removeAttribute('src')
    }
  },
  onGranted(session) {
    plate.querySelector('time').textContent = new Date(session.entitlementEndsAt).toISOString()
    image.src='/sheet.svg'
    plate.hidden=false
  }
})
image.onerror=()=>{ plate.hidden=true; client.resume() }
await client.resume()
