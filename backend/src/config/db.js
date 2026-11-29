import mongoose from "mongoose";

const connectDB = async () => {
    try {
        const uri =
            process.env.MONGODB_URI ||
            "mongodb://mongo:27017/shramavoice";

        const connection = await mongoose.connect(uri, {
            serverSelectionTimeoutMS: 30000
        });

        console.log(`MongoDB Connected: ${connection.connection.host}`);
        console.log(`Database: ${connection.connection.name}`);

    } catch (error) {
        console.error("MongoDB connection failed:", error.message);
        process.exit(1);
    }
};

export default connectDB;