import { trainFile, approveModel } from '../server/opto/train.js';
const args=process.argv.slice(2);
try {
  if(args[0]==='--approve-existing'){
    if(!args[1])throw Error('Provide a versioned model filename.');
    console.log(`Approved ${await approveModel(args[1])}. Restart the app to load it.`);
  }else{
    if(!args[0])throw Error('Usage: npm run opto:train -- /private/training.csv [--approve]');
    const result=await trainFile(args[0],{approve:args.includes('--approve')});
    console.log(JSON.stringify(result,null,2));
    console.log(result.approved?'Restart the app to load the approved model.':'Review the private evaluation report, then use npm run opto:approve -- MODEL_FILENAME.');
  }
} catch(error) {console.error(error.message);process.exitCode=1;}
