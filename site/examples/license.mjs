import { tryLicense } from './quickstart.mjs'

console.log('With approval', tryLicense(true))
console.log('On refusal', tryLicense(false))
