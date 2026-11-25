export async function withConnection(pool,fn){const client=await pool.connect();try{return await fn(client)}finally{client.release()}}
