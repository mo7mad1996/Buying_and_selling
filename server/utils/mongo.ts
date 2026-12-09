import mongoose from 'mongoose'

let connecting: Promise<typeof mongoose> | null = null

/** One shared connection, from the MONGODB_URI connection string (the database name is in it). */
export function connectMongo() {
  if (mongoose.connection.readyState === 1) return Promise.resolve(mongoose)
  if (!connecting) {
    const { mongodbUri } = useRuntimeConfig()
    connecting = mongoose
      .connect(mongodbUri, { serverSelectionTimeoutMS: 5000 })
      .catch((err) => {
        connecting = null
        throw err
      })
  }
  return connecting
}
