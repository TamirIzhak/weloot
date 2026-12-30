import type { Firestore } from 'firebase-admin/firestore';

/** Account deletion cleanup (#167): the photos the person sent in chats go; the messages stay, like their texts. */
export function deleteChatPhotosOf(db: Firestore, deleteFiles: (prefix: string) => Promise<void>) {
  return async (uid: string) => {
    const conversations = await db
      .collection('conversations')
      .where('participants', 'array-contains', uid)
      .get();
    for (const { id } of conversations.docs) await deleteFiles(`conversations/${id}/${uid}/`);
  };
}
