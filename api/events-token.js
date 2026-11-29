import { events } from '../lib/platform.js';

export const access='user';
export const methods=['GET'];

async function handler(req,res){
  const id=String(req.user.id);
  res.json(await events.grant(['user:'+id,'community']));
}
import { withAuth } from '../lib/http.js';
export default withAuth(handler);
export const config = { api: { bodyParser: false } };
