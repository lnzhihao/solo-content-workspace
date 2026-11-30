import {normalizeDouyinPosts} from './collection.mjs';

/** Provider is injected so credential and network handling remain outside domain. */
export async function collectPage({repo,fetchPage,userId,pageToken}) {
  const runId=repo.createCollection({provider:'everyinfra',platform:'douyin'});
  try {const payload=await fetchPage({userId,pageToken});const {items,nextPageToken}=normalizeDouyinPosts(payload);repo.saveCollection(runId,items);return {runId,count:items.length,nextPageToken,items};}
  catch(error){repo.failCollection(runId,typeof error?.code==='string'?error.code:'COLLECTION_FAILED');throw error;}
}
