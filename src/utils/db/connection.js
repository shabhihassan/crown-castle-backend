import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

export const connectDB = async () => {
	try {
		const { connection } = await mongoose.connect(process.env.MONGODB_URL);
		console.log(`Connected with database ${connection.host} 💚 .`);
	} catch (error) {
		console.error('Database connection failed:', error.message);
		// Without a database every request would fail; exit so the process manager restarts us
		process.exit(1);
	}
};
