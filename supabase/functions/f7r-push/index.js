import webpush from 'npm:web-push@3.6.7';
import {handlePush} from './handler.js';
Deno.serve(request=>handlePush(request,{push:webpush}));
